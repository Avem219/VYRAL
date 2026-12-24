import { VyralMark } from "./vyral-mark";
export function LoadingScreen() {
  return <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-void">
    <VyralMark size={76} className="vyral-loading-mark" />
    <div className="text-sm font-semibold tracking-[0.24em]">VYRAL</div>
  </div>;
}
