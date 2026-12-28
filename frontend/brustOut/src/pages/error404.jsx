import { Link } from "react-router-dom";

export default function Error404() {
  return (
    <div className="min-h-[calc(100vh-12rem)] flex flex-col justify-center items-center px-4 py-16 text-center">
      <p className="sanctuary-eyebrow mb-3">Lost in the quiet</p>
      <h1 className="font-display text-7xl sm:text-8xl text-[#f2ede4]">404</h1>
      <p className="mt-3 max-w-md text-sm sm:text-base text-[#98a3a1]">
        This page doesn&apos;t exist—or it may have moved. You can head back to
        the main sanctuary anytime.
      </p>
      <Link
        to="/"
        className="emomate-primary-btn mt-8 rounded-full px-7 py-3 text-sm"
      >
        ← Back to Home
      </Link>
    </div>
  );
}
