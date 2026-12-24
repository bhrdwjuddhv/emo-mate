import { Link } from "react-router-dom";

function Error404() {
  return (
    <div className="flex flex-col justify-center items-center py-12">
      <div>
        <svg
          width="600"
          height="300"
          viewBox="0 0 600 300"
          xmlns="http://www.w3.org/2000/svg"
          className="max-w-full h-auto"
        >
          <defs>
            <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#5048e5" />
              <stop offset="100%" stopColor="#91c3fd" />
            </linearGradient>
          </defs>

          <rect width="100%" height="100%" fill="#020517" />

          <text
            x="50%"
            y="50%"
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="140"
            fontWeight="800"
            fontFamily="Arial, Helvetica, sans-serif"
            fill="url(#grad)"
            letterSpacing="10"
          >
            404
          </text>

          <text
            x="50%"
            y="72%"
            textAnchor="middle"
            fontSize="20"
            fontFamily="Arial, Helvetica, sans-serif"
            fill="#cbd5f5"
            opacity="0.9"
          >
            Page Not Found
          </text>
        </svg>
      </div>
      <Link
        to="/"
        className="rounded-4xl bg-[#5048e5] py-2 px-4 text-white hover:bg-linear-to-r ease-in duration-200 hover:shadow-lg hover:shadow-[#5048e5]/50 hover:scale-105 to-[#91c3fd] from-[#5048e5]"
      >
        &#8592; Back to Home
      </Link>
    </div>
  );
}

export default Error404;
