import Link from "next/link";
import { Clause, LegalPage } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Privacy Policy · Shortlisted", description: "What Shortlisted collects, why, who it's shared with, and how to delete it." };

const mail = <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>;

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <p className="m-0">
          {LEGAL.product} checks whether AI assistants recommend a business and suggests fixes. This page explains what we collect to do that, why, who we share it with, and how to delete it. {LEGAL.product} is operated by {LEGAL.operator}, {LEGAL.operatorDesc} (“we”). Questions: {mail}.
        </p>
      }
    >
      <Clause n={1} title="What we collect">
        <ul>
          <li><strong>Account details:</strong> your email address and, if you add it, your name. If you sign in with Google, we receive your name, email address and profile picture from Google. We don’t receive your Google password.</li>
          <li><strong>Businesses you check:</strong> the website address and optional city you enter, plus what we read from that website’s public pages (business name, category, services, phone number, and technical signals such as structured data and robots.txt).</li>
          <li><strong>Scan results:</strong> the questions asked, the AI assistants’ answers, the businesses and websites they mention, your score, and the tasks you tick off.</li>
          <li><strong>Settings:</strong> your email alert choices.</li>
          <li><strong>Billing records:</strong> your plan, subscription status and renewal dates. Payments are handled by Paddle (see section 4). We never see or store your full card number; we show only the card brand, last four digits and expiry date that Paddle returns.</li>
          <li><strong>Usage and abuse prevention:</strong> counts of checks run, and your IP address and a browser cookie to limit free checks. These counters are deleted after about 2 months.</li>
          <li><strong>Technical logs:</strong> our hosting providers keep standard request logs (IP address, browser, time) for security and debugging.</li>
        </ul>
      </Clause>

      <Clause n={2} title="Why we use it">
        <ul>
          <li>To run checks and reports you ask for, and re-scan tracked businesses each week.</li>
          <li>To sign you in, keep your account secure, and send the sign-in links and alert emails you chose.</li>
          <li>To manage your subscription and tell you about billing problems.</li>
          <li>To prevent abuse and keep costs under control (for example, limits on free checks).</li>
        </ul>
        <p>We don’t sell your data, use it for advertising, or use it to train AI models. We use it because it’s needed to provide the service you asked for (contract), to keep the service secure (legitimate interests), or because you chose it (for example, alert emails).</p>
      </Clause>

      <Clause n={3} title="Cookies">
        <p>We use only the cookies needed to keep you signed in. We don’t use analytics, advertising or tracking cookies. Paddle’s checkout may set its own cookies when you open it, to process payment and prevent fraud.</p>
      </Clause>

      <Clause n={4} title="Who we share data with">
        <p>We use these service providers to run {LEGAL.product}. Each gets only what it needs:</p>
        <ul>
          <li><strong>OpenAI</strong>, and <strong>Google (Gemini)</strong> when enabled: receive the questions we ask on your behalf, and the business details and public web pages needed to read answers and suggest fixes. Their API terms say this data isn’t used to train their models.</li>
          <li><strong>Supabase</strong>: our database and sign-in provider. Your account and scan data are stored there (EU region).</li>
          <li><strong>Vercel</strong>: hosts the website and runs our servers.</li>
          <li><strong>Paddle</strong>: our merchant of record. Paddle sells the subscription to you, takes payment, handles tax, and issues invoices under its own <a href="https://www.paddle.com/legal/privacy" target="_blank" rel="noopener">privacy policy</a>.</li>
          <li><strong>Resend</strong>: sends alert emails.</li>
          <li><strong>Google</strong>: only if you choose “Continue with Google” to sign in.</li>
        </ul>
        <p>We also fetch public pages from the websites you check and from directories and review sites, to see whether a business is listed there. We may disclose data if the law requires it.</p>
      </Clause>

      <Clause n={5} title="Where data is processed">
        <p>Our providers process data in several countries, including the European Union and the United States. Where we rely on them, they use standard safeguards such as the EU Standard Contractual Clauses.</p>
      </Clause>

      <Clause n={6} title="How long we keep it">
        <ul>
          <li>Account, business and scan data: until you delete it or delete your account.</li>
          <li>Free checks run without an account: kept so the result link keeps working. Email us to have one removed.</li>
          <li>IP-based limits: the day they’re counted.</li>
          <li>Billing records held by Paddle: as long as tax law requires, under Paddle’s policy.</li>
        </ul>
      </Clause>

      <Clause n={7} title="Your choices and rights">
        <ul>
          <li><strong>Delete your account</strong> at any time in Profile → Account. This erases your businesses, reports, history and login straight away, and cancels any subscription.</li>
          <li><strong>Stop tracking</strong> a business or <strong>turn off alert emails</strong> in your Profile.</li>
          <li><strong>Access, correct or export</strong> your data, or object to how we use it, by emailing {mail}. We reply within 30 days.</li>
          <li>If you’re in the EU or UK, you can also complain to your local data protection authority.</li>
        </ul>
      </Clause>

      <Clause n={8} title="Security">
        <p>Data is encrypted in transit. Database access is restricted by row-level security, and only our servers hold the keys that can read other users’ data. No system is perfectly secure; if a breach affects you, we’ll tell you without undue delay.</p>
      </Clause>

      <Clause n={9} title="Children">
        <p>{LEGAL.product} is a business tool and isn’t meant for anyone under 16. We don’t knowingly collect their data.</p>
      </Clause>

      <Clause n={10} title="Changes">
        <p>If we change this policy, we’ll update the date at the top. For significant changes we’ll email account holders before they take effect. See also our <Link href="/terms">Terms of Service</Link>.</p>
      </Clause>
    </LegalPage>
  );
}
