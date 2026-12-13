import Image from "next/image";
import Link from "next/link";

const posters = [
  "/quad-rave.jpg",
  "/antag-fest.jpg",
  "/wavestar-ibadan.jpg",
  "/badagry-to-the-world.jpg",
  "/antag-fest.jpg",
  "/quad-rave.jpg",
  "/wavestar-ibadan.jpg",
  "/badagry-to-the-world.jpg",
  "/quad-rave.jpg",
];

export default function AuthVisual() {
  return (
    <aside className="relative hidden min-h-screen w-1/2 overflow-hidden bg-[#06301C] md:block">
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <div className="absolute -left-[10%] -top-[9%] grid h-[120%] w-[125%] -rotate-[5deg] grid-cols-3 gap-3 p-3">
          {posters.map((src, index) => (
            <div
              key={`${src}-${index}`}
              className="auth-tile-enter relative min-h-[220px] overflow-hidden rounded-[16px] shadow-[0_16px_38px_rgba(0,0,0,0.22)]"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="(min-width: 1024px) 22vw, 0px"
                className="object-cover"
                priority={index < 3}
              />
            </div>
          ))}
        </div>
        <div className="absolute inset-0 bg-[#06301C]/20" />
        <div className="absolute inset-x-0 bottom-0 h-[58%] bg-[linear-gradient(to_top,#06301C_10%,rgba(6,48,28,0.78)_43%,transparent)]" />
      </div>

      <Link
        href="/"
        className="absolute left-8 top-8 z-10 flex h-10 w-[132px] items-center justify-center overflow-hidden rounded-full bg-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <Image
          src="/logo.jpeg"
          alt="Spotpass"
          width={150}
          height={86}
          className="h-10 w-[132px] object-cover"
        />
      </Link>

      <div className="absolute inset-x-0 bottom-0 z-10 p-8 xl:p-10">
        <p className="text-[10px] font-bold tracking-[0.18em] text-[#9BE0B4]">
          SPOTPASS
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-tight tracking-tight text-white xl:text-5xl">
          Your spot. Your pass.
        </h1>
        <p className="mt-3 text-[10px] font-semibold tracking-[0.14em] text-white/65">
          LIVE EVENTS ACROSS LAGOS, IFE, ABUJA &amp; OSOGBO
        </p>
      </div>
    </aside>
  );
}
