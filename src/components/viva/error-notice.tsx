import { AlertCircle } from "lucide-react";

export function ErrorNotice({ message }: { message: string }) {
  return <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm leading-6 text-destructive"><AlertCircle className="mt-1 size-4 shrink-0" aria-hidden="true" /><p>{message}</p></div>;
}
