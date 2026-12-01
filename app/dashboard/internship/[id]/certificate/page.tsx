"use client";

import { use } from "react";
import ProgramCertificates from "@/app/components/program-certificates";

export default function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ProgramCertificates programId={id} programType="internship" />;
}
