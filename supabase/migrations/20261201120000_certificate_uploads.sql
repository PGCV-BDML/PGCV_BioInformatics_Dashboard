-- ============================================================
-- 20261201120000_certificate_uploads.sql
--
-- Certificates are no longer drawn by the dashboard. Staff make each
-- participant's certificate elsewhere and upload that file here, one per
-- participant per program.
--
-- A learner can read their certificate (row and file) only after they have
-- submitted the program's evaluation. Staff can upload before then; the
-- learner is notified on upload and unlocks it by submitting.
--
-- Uploaded files live in the private `certificates` bucket under
-- `{program_id}/{participant_id}/{unix_ms}-{slug}.ext` and are opened through
-- short-lived signed URLs (see lib/certificate-file.ts).
-- ============================================================

-- ---------- certificate: file columns ----------
ALTER TABLE public.certificate
  ADD COLUMN IF NOT EXISTS file_path text NULL,
  ADD COLUMN IF NOT EXISTS file_name text NULL,
  ADD COLUMN IF NOT EXISTS file_size bigint NULL,
  ADD COLUMN IF NOT EXISTS uploaded_by uuid NULL
    REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.certificate.file_path IS
  'Object key in the certificates bucket for the uploaded certificate.';
COMMENT ON COLUMN public.certificate.file_name IS
  'Original name of the uploaded file, used as the download name.';
COMMENT ON COLUMN public.certificate.uploaded_by IS
  'Staff member who uploaded the current file.';
COMMENT ON COLUMN public.certificate.pdf_link IS
  'Legacy external link from before certificates were uploaded.';

-- ---------- one certificate per participant per program ----------
-- Nothing in the app created certificate rows before this, but hand-made or
-- seeded rows may repeat. None of them carry a file yet, so keep the most
-- useful one per pair (has a link, then most recently issued/created) and drop
-- the rest before adding the constraint.
DELETE FROM public.certificate c
USING (
  SELECT id,
         row_number() OVER (
           PARTITION BY program_id, participant_id
           ORDER BY (pdf_link IS NOT NULL) DESC,
                    issued_at DESC NULLS LAST,
                    created_at DESC NULLS LAST,
                    id
         ) AS rn
  FROM public.certificate
) ranked
WHERE c.id = ranked.id
  AND ranked.rn > 1;

ALTER TABLE public.certificate
  DROP CONSTRAINT IF EXISTS certificate_program_participant_key;
ALTER TABLE public.certificate
  ADD CONSTRAINT certificate_program_participant_key
  UNIQUE (program_id, participant_id);

CREATE INDEX IF NOT EXISTS idx_certificate_file_path
  ON public.certificate (file_path)
  WHERE file_path IS NOT NULL;

-- ---------- has the caller submitted this program's evaluation? ----------
-- Mirrors hasEvaluationAnswers() in lib/evaluation-summary.ts: a response
-- counts once at least one answer is filled in. A cleared evaluation (answers
-- wiped to {}) does not count.
CREATE OR REPLACE FUNCTION public.has_submitted_program_evaluation(p_program_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assessment a
    JOIN public.assessment_response r ON r.assessment_id = a.id
    WHERE a.program_id = p_program_id
      AND a.type = 'evaluation'::assessment_type
      AND r.participant_id = auth.uid()
      AND jsonb_typeof(r.answers) = 'object'
      AND EXISTS (
        SELECT 1
        FROM jsonb_each(r.answers) AS e(key, value)
        WHERE CASE jsonb_typeof(e.value)
          WHEN 'null' THEN false
          WHEN 'string' THEN btrim(e.value #>> '{}', E' \t\n\r') <> ''
          WHEN 'object' THEN e.value <> '{}'::jsonb
          ELSE true
        END
      )
  );
$$;

REVOKE ALL ON FUNCTION public.has_submitted_program_evaluation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_submitted_program_evaluation(uuid) TO authenticated;

-- ---------- certificate: learners read their own after the evaluation ----------
DROP POLICY IF EXISTS "certificate select" ON public.certificate;
CREATE POLICY "certificate select"
  ON public.certificate FOR SELECT TO authenticated
  USING (
    get_user_role()::text = ANY (ARRAY['team_lead'::text, 'team_member'::text])
    OR (
      get_user_role()::text = ANY (ARRAY['trainee'::text, 'intern'::text])
      AND participant_id = auth.uid()
      AND has_submitted_program_evaluation(program_id)
    )
  );
-- Insert / update / delete stay staff-only (22_rls_policies.sql).

-- ---------- stamp issued_at / uploaded_by when a file lands ----------
CREATE OR REPLACE FUNCTION public.certificate_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.file_path IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.file_path IS DISTINCT FROM OLD.file_path) THEN
    NEW.issued_at := now();
    NEW.uploaded_by := COALESCE(auth.uid(), NEW.uploaded_by);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS certificate_before_write ON public.certificate;
CREATE TRIGGER certificate_before_write
  BEFORE INSERT OR UPDATE ON public.certificate
  FOR EACH ROW
  EXECUTE FUNCTION public.certificate_before_write();

-- ---------- notify the participant when their certificate is uploaded ----------
CREATE OR REPLACE FUNCTION public.certificate_notify_participant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
  v_type text;
BEGIN
  IF NEW.file_path IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.file_path IS NOT DISTINCT FROM OLD.file_path THEN
    RETURN NEW;
  END IF;

  -- A replaced file doesn't need a second unread banner.
  IF EXISTS (
    SELECT 1
    FROM public.notifications
    WHERE type = 'certificate_ready'
      AND target_user_id = NEW.participant_id
      AND (payload->>'certificate_id') = NEW.id::text
      AND is_read = false
  ) THEN
    RETURN NEW;
  END IF;

  SELECT title, type::text INTO v_title, v_type
  FROM public.training_program
  WHERE id = NEW.program_id;

  INSERT INTO public.notifications (type, payload, target_user_id)
  VALUES (
    'certificate_ready',
    jsonb_build_object(
      'certificate_id', NEW.id,
      'program_id', NEW.program_id,
      'program_title', v_title,
      'program_type', v_type
    ),
    NEW.participant_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS certificate_notify_participant ON public.certificate;
CREATE TRIGGER certificate_notify_participant
  AFTER INSERT OR UPDATE OF file_path ON public.certificate
  FOR EACH ROW
  EXECUTE FUNCTION public.certificate_notify_participant();

-- ---------- storage bucket ----------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'certificates',
  'certificates',
  false,
  26214400, -- 25 MB; mirrored by MAX_CERTIFICATE_BYTES in lib/certificate-file.ts
  ARRAY['application/pdf', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- A learner may read an object only while it is the current file on their own
-- certificate row and they have submitted that program's evaluation. Matching
-- on the row (not on path segments) means a guessed key reads nothing.
CREATE OR REPLACE FUNCTION public.can_read_certificate_object(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.certificate c
    WHERE c.file_path = p_name
      AND c.participant_id = auth.uid()
      AND get_user_role()::text = ANY (ARRAY['trainee'::text, 'intern'::text])
      AND has_submitted_program_evaluation(c.program_id)
  );
$$;

REVOKE ALL ON FUNCTION public.can_read_certificate_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_certificate_object(text) TO authenticated;

DROP POLICY IF EXISTS "certificates readable by staff and their participant"
  ON storage.objects;
CREATE POLICY "certificates readable by staff and their participant"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'certificates'
    AND (
      public.get_user_role()::text = ANY (ARRAY['team_lead', 'team_member'])
      OR public.can_read_certificate_object(name)
    )
  );

DROP POLICY IF EXISTS "certificates writable by staff" ON storage.objects;
CREATE POLICY "certificates writable by staff"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'certificates'
    AND public.get_user_role()::text = ANY (ARRAY['team_lead', 'team_member'])
  );

DROP POLICY IF EXISTS "certificates updatable by staff" ON storage.objects;
CREATE POLICY "certificates updatable by staff"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'certificates'
    AND public.get_user_role()::text = ANY (ARRAY['team_lead', 'team_member'])
  )
  WITH CHECK (
    bucket_id = 'certificates'
    AND public.get_user_role()::text = ANY (ARRAY['team_lead', 'team_member'])
  );

DROP POLICY IF EXISTS "certificates deletable by staff" ON storage.objects;
CREATE POLICY "certificates deletable by staff"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'certificates'
    AND public.get_user_role()::text = ANY (ARRAY['team_lead', 'team_member'])
  );
