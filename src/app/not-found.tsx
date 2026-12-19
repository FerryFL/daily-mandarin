import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
      <div className="text-6xl font-black text-[#FF5A5F] hanzi-font">哎呀</div>
      <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
        Page Not Found
      </h1>
      <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md">
        The video or page you are looking for doesn&apos;t exist or was moved.
      </p>
      <Link
        href="/"
        className="inline-flex items-center px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 transition-all"
      >
        Back to Home
      </Link>
    </div>
  );
}
