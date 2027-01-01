/**
 * What the site keeps about visitors. Google asks for this page before it lets anyone but listed
 * testers sign in, so it has to say what the code really does: change the code and change this too.
 */
import { Link } from 'react-router-dom';
import { Namam } from '../components/Art';
import { ThemeButton } from '../components/ui';
import { useT } from '../lib/i18n';
import { useMeta } from '../lib/store';

const ISSUES = 'https://github.com/lalithsagar18/TTD-SMART-QUEUE/issues';

/** `sms`: whether sign-in codes are texted on this server, so the page says what happens now. */
const sections = (sms: boolean): [title: string, points: string[]][] => [
  [
    'What the site keeps',
    [
      'With Google sign-in: your name, your email address and Google’s ID number for your account. Never your password, your contacts or anything else in your Google account.',
      sms
        ? 'With a mobile number: the number. The SMS company Twilio makes the one-time code and texts it to you; if this site keeps a copy, it is scrambled.'
        : 'With a mobile number: the number, and a one-time code stored only in scrambled form.',
      'When you book: the name, age and gender of each pilgrim you enter, and the darshan time.',
      'What you add: family members and the places they report, feedback, and help requests with your name and the place you pick.',
      'The site never asks for your GPS location.',
    ],
  ],
  [
    'Who can see it',
    [
      'This is a demo, so anyone can open its control room and gate screens. Other visitors see your name shortened and your pass code hidden, and words you type are shown only in your own browser.',
      sms
        ? 'The one-time code is texted to your phone, so only someone with that phone can open your account.'
        : 'The one-time code is shown on screen, so anyone who types your mobile number can open that account. Use a made-up number.',
      'Nothing is sold, and nothing is used for advertising.',
    ],
  ],
  [
    'Other services the site uses',
    [
      'Vercel hosts the site and, like any web host, sees your network address. The database is held by Neon in Singapore.',
      'Google provides the sign-in button and the fonts.',
      ...(sms ? ['Twilio receives your mobile number to text the sign-in code, and keeps its own record of the messages it sends.'] : []),
      'The weather comes from Open-Meteo. Our server asks for it, and nothing about you is sent.',
      'Voice commands use your browser’s speech recognition, which may send the sound to the maker of your browser.',
      'The Seva Mitra helper answers from built-in text. If an AI service is switched on, your question, your last few messages and the details of your next pass (not your name) are sent to Anthropic to answer it.',
    ],
  ],
  [
    'How long it is kept',
    [
      'While the site is a demo, accounts and what they hold are deleted after about two days.',
      'One-time codes, and the network address used to stop too many tries, are kept for about a day.',
    ],
  ],
  [
    'On your device',
    [
      'Your browser keeps your settings, your sign-in, passes saved for use without a network and a random key that keeps demo visitors apart. The site sets no cookies of its own; Google’s sign-in may set its own.',
      'The gate screen reads passes with the camera. No picture is sent or kept.',
    ],
  ],
];

export function Privacy() {
  const { t } = useT();
  const { sms = false } = useMeta();
  return (
    <div className="mx-auto max-w-2xl px-4 py-4 sm:px-8">
      <header className="flex items-center justify-between gap-2">
        <Link to="/" className="flex min-h-[2.75rem] min-w-0 items-center gap-2">
          <Namam />
          <span className="font-display text-lg leading-tight">{t('appName')}</span>
        </Link>
        <ThemeButton />
      </header>
      {/* written in English only, so a screen reader must not read it as Telugu or Hindi */}
      <main lang="en" tabIndex={-1} className="py-8">
        <h1 className="font-display text-4xl">Privacy</h1>
        <p className="mt-3 text-muted">TTD Smart Queue is a concept demo, not an official TTD service. Please try it with made-up names and details.</p>
        {sections(sms).map(([title, points]) => (
          <section key={title} className="mt-8">
            <h2 className="font-display text-2xl">{title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-gold">
              {points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
        <section className="mt-8">
          <h2 className="font-display text-2xl">Questions</h2>
          <p className="mt-3">
            <a href={ISSUES} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              Open an issue on the project’s GitHub page
            </a>
            . Issues are public, so leave personal details out.
          </p>
        </section>
        <p className="mt-8 text-sm text-muted">Last updated 1 January 2027.</p>
      </main>
    </div>
  );
}
