import Link from "next/link";
import { MapPin, Search, Music2, Route, MessageCircle, QrCode } from "lucide-react";
import Navbar from "@/components/Navbar";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#06301C]">
      <Navbar />

      <main className="mx-auto max-w-[1180px] px-4 pb-16">
        <section className="relative overflow-hidden rounded-b-[24px] bg-[#F8FAF9] px-5 pb-10 pt-12 text-center sm:pt-16">
          <p className="mb-3 text-[10px] font-extrabold tracking-[0.12em] text-[#0FA958]">
            Lagos • Ile-Ife • Abuja • Osogbo
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-black leading-[1.05] tracking-tight text-[#06301C] sm:text-5xl">
            Live events, minus the guesswork.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-slate-500">
            One place for everything happening around you.
            <br />
            Which going, shortest route to the gate, and your QR ticket.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <Link
              href="/events"
              className="flex h-11 items-center rounded-full bg-[#06301C] px-5 text-xs font-bold text-white"
            >
              Explore Events
            </Link>
            <Link
              href="/organizer/create"
              className="flex h-11 items-center rounded-full border border-slate-300 bg-white px-5 text-xs font-bold text-[#06301C]"
            >
              Host an Event
            </Link>
          </div>

          <div className="relative mx-auto mt-10 h-[330px] max-w-[700px]">
            <div className="absolute left-1/2 top-0 h-[318px] w-[210px] -translate-x-1/2 rounded-[26px] border-[7px] border-[#06301C] bg-[#F7FAF8] p-3 shadow-[0_18px_45px_rgba(6,48,28,0.18)]">
              <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 text-[8px]">
                <span className="font-black text-[#06301C]">Lagoe, 11</span>
                <span className="rounded-full bg-[#E8F5E9] px-2 py-1 font-bold text-[#0FA958]">NG</span>
              </div>
              <div className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-[8px] text-slate-400">
                <Search size={10} />
                Search artists, events...
              </div>
              <div className="mt-3 rounded-xl bg-[#06301C] p-3 text-left text-white">
                <p className="text-[7px] font-bold text-white/65">Searchin Events</p>
                <p className="mt-2 text-[13px] font-black">Eko Afrobeats Night</p>
                <p className="mt-1 text-[7px] text-white/70">Starts in 2 hrs</p>
                <div className="mt-3 h-12 rounded-lg bg-[linear-gradient(135deg,#0FA958_0%,#06301C_80%)]" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white p-2 text-left">
                  <p className="text-[7px] font-bold">Upcoming Events</p>
                  <p className="mt-1 text-[6px] text-slate-400">Lagos • this week</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 text-left">
                  <p className="text-[7px] font-bold">Shortest Route</p>
                  <p className="mt-1 text-[6px] text-slate-400">Live map</p>
                </div>
              </div>
            </div>

            <div className="absolute left-[4%] top-12 hidden h-[92px] w-[110px] items-center justify-center rounded-[18px] bg-[#06301C] text-left text-white shadow-lg sm:flex">
              <div className="px-4">
                <Music2 size={14} className="mb-2" />
                <p className="text-sm font-black">Music</p>
                <p className="mt-1 text-[7px] text-white/60">Concerts &amp; parties</p>
              </div>
            </div>
            <div className="absolute right-[6%] top-24 hidden h-[72px] w-[108px] items-center rounded-[16px] bg-[#F9B22E] px-4 text-left text-[#06301C] shadow-lg sm:flex">
              <div>
                <p className="text-lg leading-none">♫</p>
                <p className="mt-2 text-xs font-black">Nights</p>
                <p className="mt-1 text-[7px]">Out late, home safe</p>
              </div>
            </div>
            <div className="absolute left-[8%] top-[150px] hidden h-[72px] w-[96px] items-center rounded-[14px] border border-slate-100 bg-[#E8F5E9] px-3 text-left shadow-lg sm:flex">
              <div>
                <MapPin size={12} />
                <p className="mt-2 text-xs font-black">Talks</p>
                <p className="mt-1 text-[7px] text-slate-500">Tech • network</p>
              </div>
            </div>
            <div className="absolute right-[3%] top-[210px] hidden h-[72px] w-[108px] items-center rounded-[16px] border border-slate-100 bg-white px-4 text-left shadow-lg sm:flex">
              <div>
                <span className="text-[10px]">🎓</span>
                <p className="mt-2 text-xs font-black">Campus</p>
                <p className="mt-1 text-[7px] text-slate-500">Student events</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-4 text-center">
          <h2 className="mx-auto max-w-xl text-2xl font-black leading-tight sm:text-3xl">
            The city is already buzzing. It just needed somewhere to{" "}
            <span className="text-[#12A44A]">land</span>.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-[9px] leading-5 text-slate-500">
            Built for Nigerian festivals, bus fares, and real-time Mixed NGN tickets,
            seamless QR gate check-in, and shortest routes straight to your next event.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <article className="rounded-[18px] border border-slate-100 bg-[#F1F7F3] p-5 text-left">
              <div className="rounded-xl bg-[#06301C] p-4 text-white">
                <p className="text-xs font-bold">Available</p>
                <p className="mt-1 text-xl font-black">₦45,000</p>
                <p className="mt-2 text-[7px] text-white/55">Available balance • 100%</p>
              </div>
              <h3 className="mt-4 text-sm font-black">Instant NGN Payouts</h3>
              <p className="mt-2 text-[9px] leading-4 text-slate-500">
                Keep every sale moving with fast and reliable NGN payouts.
              </p>
            </article>

            <article className="rounded-[18px] border border-slate-100 bg-white p-5 text-left">
              <div className="flex h-[90px] items-center justify-center rounded-xl bg-[#06301C]">
                <QrCode size={44} className="text-white" />
              </div>
              <div className="-mt-3 flex justify-center">
                <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-[8px] font-black text-[#06301C]">
                  Valid. Let them in
                </span>
              </div>
              <h3 className="mt-4 text-sm font-black">One-Tap Gate Check-In</h3>
              <p className="mt-2 text-[9px] leading-4 text-slate-500">
                Scan QR codes in seconds for smooth, secure entry.
              </p>
            </article>

            <article className="rounded-[18px] border border-slate-100 bg-white p-5 text-left">
              <div className="rounded-xl bg-[#F3F7F4] p-3">
                <div className="mb-2 flex items-center gap-2 text-[9px] font-bold">
                  <MessageCircle size={12} />
                  Live Chat &amp; Shortest Route
                </div>
                <div className="rounded-lg bg-white p-3 text-[8px] text-slate-500">
                  Start Lagos
                </div>
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#06301C] px-3 py-2 text-[8px] text-white">
                  <Route size={12} />
                  Use this route. Saves 18 min.
                </div>
              </div>
              <h3 className="mt-4 text-sm font-black">Live Chat &amp; Shortest Route</h3>
              <p className="mt-2 text-[9px] leading-4 text-slate-500">
                Find the crowd and the easiest way to every venue.
              </p>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
}
