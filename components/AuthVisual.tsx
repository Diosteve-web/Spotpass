import Link from "next/link";
import Image from "next/image";

const tiles = [
  { src: "/images (1).jpg", className: "col-span-2 row-span-2", delay: "0ms" },
  { src: "/images (2).jpg", className: "", delay: "80ms" },
  { src: "/HZCAuycWIAAoNKF.jpg", className: "", delay: "160ms" },
  { src: "/images.jpg", className: "", delay: "240ms" },
  { src: "/WhatsApp Image 2026-12-11 at 02.00.15.jpeg", className: "col-span-2", delay: "320ms" },
];

export default function AuthVisual() {
  return (
    <section className="relative hidden min-h-screen w-1/2 overflow-hidden bg-[#06301C] lg:flex">
      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-2 p-4">
        {tiles.map((tile) => (
          <div
            key={tile.src}
            className={`auth-tile-enter relative min-h-0 overflow-hidden rounded-[8px] ${tile.className}`}
            style={{ animationDelay: tile.delay }}
          >
            <Image
              src={tile.src}
              alt=""
              fill
              sizes="50vw"
              className="object-cover"
              priority
            />
          </div>
        ))}
        <div className="auth-tile-enter relative overflow-hidden rounded-[8px]" style={{ animationDelay: "400ms" }}>
          <Image src="/images (1).jpg" alt="" fill sizes="20vw" className="object-cover" />
        </div>
        <div className="auth-tile-enter relative overflow-hidden rounded-[8px]" style={{ animationDelay: "480ms" }}>
          <Image src="/images (2).jpg" alt="" fill sizes="20vw" className="object-cover" />
        </div>
      </div>

      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(6,48,28,0.05)_30%,rgba(6,48,28,0.92)_100%)]" />

      <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
        <Link href="/" className="flex items-center gap-2 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white text-xl font-black text-[#06301C]">
            S
          </span>
          <span className="text-lg font-bold">Spotpass</span>
        </Link>

        <div className="mb-10">
          <p className="mb-3 text-xs font-bold tracking-[0.16em] text-[#78C398]">
            SPOTPASS
          </p>
          <h1 className="text-4xl font-black leading-tight text-white xl:text-5xl">
            Your spot. Your pass.
          </h1>
          <p className="mt-4 text-[10px] font-bold tracking-[0.12em] text-white/65">
            LIVE EVENTS ACROSS LAGOS, IFE, ABUJA &amp; OSOGBO
          </p>
        </div>
      </div>
    </section>
  );
}
