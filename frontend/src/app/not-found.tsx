import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
      <p className="text-6xl font-bold text-[#1B4332]">404</p>
      <h1 className="mt-4 text-xl font-bold text-[#1B4332]">This page could not be found</h1>
      <p className="mt-2 text-sm text-slate-500">The link may be wrong or the page may have moved.</p>
      <Link href="/" className="mt-6 px-6 py-3 bg-[#1B4332] text-white rounded-2xl font-bold hover:opacity-90">
        Back to home
      </Link>
    </div>
  );
}
