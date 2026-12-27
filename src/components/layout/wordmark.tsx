import { AudioLines } from "lucide-react";

export function Wordmark() {
  return <div className="flex items-center gap-2.5" aria-label="Bodh-AI by Bodh-AI">
    <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-white"><AudioLines className="size-5" aria-hidden="true" /></span>
    <span className="text-[23px] font-semibold tracking-[-1px]">Bodh-AI<span className="text-primary">?</span></span>
  </div>;
}
