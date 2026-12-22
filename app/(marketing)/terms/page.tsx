import Link from "next/link";
import { Clause, LegalPage } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Terms of Service · Shortlisted", description: "The rules for using Shortlisted, including billing, cancellation and refunds." };

const mail = <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>;

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={
        <p className="m-0">
          These terms apply when you use {LEGAL.product}, operated by {LEGAL.operator}, {LEGAL.operatorDesc} (“we”, “us”). By creating an account or running a check, you agree to them. If you don’t agree, please don’t use the service. Questions: {mail}.
        </p>
      }
    >
      <Clause n={1} title="What Shortlisted does">
        <p>{LEGAL.product} asks AI assistants such as ChatGPT (and Gemini, when enabled) the questions your customers might ask, and shows whether your business is mentioned, who is recommended instead, where the answers come from, and suggested fixes.</p>
        <p><strong>Scores are estimates.</strong> AI answers change from one moment to the next and differ between people, places and accounts. A score reflects the answers we received when we checked; it isn’t a guarantee of what anyone else will see. Following our suggestions doesn’t guarantee that any AI assistant will recommend you.</p>
      </Clause>

      <Clause n={2} title="Your account">
        <ul>
          <li>You need a valid email address to create an account. Keep access to it secure; anyone who can open your sign-in emails can sign in.</li>
          <li>You must be at least 16 and using {LEGAL.product} for a business purpose.</li>
          <li>You’re responsible for what happens under your account.</li>
        </ul>
      </Clause>

      <Clause n={3} title="Acceptable use">
        <p>You may check your own businesses and businesses you work for or are evaluating. You must not:</p>
        <ul>
          <li>use the service to harass, defame or impersonate anyone;</li>
          <li>try to get around plan limits, for example by creating many accounts;</li>
          <li>scrape, overload, reverse-engineer or attack the service;</li>
          <li>resell the service or its reports as your own product without our written permission.</li>
        </ul>
        <p>We may suspend or close accounts that break these rules.</p>
      </Clause>

      <Clause n={4} title="Plans, billing and Paddle">
        <ul>
          <li>Free checks are free and limited: 3 without an account, then 1 a day with a free account.</li>
          <li>Paid plans (Pro and Agency) are subscriptions billed monthly or yearly in advance, at the price shown when you subscribe.</li>
          <li>Our order process is run by our online reseller <strong>Paddle.com</strong>. Paddle is the <strong>merchant of record</strong> for all orders: it sells the subscription to you, handles payment, tax and invoices, and provides customer service for billing questions. Paddle’s <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener">buyer terms</a> apply to your purchase.</li>
          <li>Subscriptions renew automatically until cancelled. If a payment fails, Paddle retries; if it keeps failing, the subscription ends.</li>
          <li>When you change plan, Paddle charges or credits the prorated difference straight away.</li>
          <li>We may change prices. For an existing subscription, we’ll tell you by email at least 30 days before a new price applies, and you can cancel before then.</li>
        </ul>
      </Clause>

      <Clause n={5} title="Cancellation and refunds">
        <ul>
          <li><strong>Cancel any time</strong> in Profile → Billing. Your plan stays active until the end of the period you’ve paid for, then stops renewing. Weekly scans stop and full reports lock; your history is kept.</li>
          <li><strong>Refunds:</strong> if you’re not happy, email {mail} within {LEGAL.refundDays} days of a payment and we’ll refund that payment in full through Paddle. After {LEGAL.refundDays} days, payments aren’t refundable, except where the law requires.</li>
          <li><strong>Deleting your account</strong> cancels your subscription immediately. You can still ask for a refund within the {LEGAL.refundDays}-day window.</li>
        </ul>
      </Clause>

      <Clause n={6} title="Your content and our content">
        <ul>
          <li>You keep any rights you have in the websites and details you submit. You give us permission to use them to provide the service, including sending them to the AI and data providers listed in our <Link href="/privacy">Privacy Policy</Link>.</li>
          <li>Reports, ready-to-paste text and code we generate for you are yours to use for your business.</li>
          <li>AI answers shown in reports come from third-party AI services; we show them as received and don’t endorse their content.</li>
          <li>The {LEGAL.product} software, design and brand belong to us.</li>
        </ul>
      </Clause>

      <Clause n={7} title="Third-party services">
        <p>{LEGAL.product} relies on services we don’t control, including OpenAI, Google, Paddle, Supabase and Vercel. If one of them changes or stops working, parts of {LEGAL.product} may change or be unavailable. Links to other websites, such as directories we suggest, are for your convenience; their terms apply there.</p>
      </Clause>

      <Clause n={8} title="Availability and changes">
        <p>We work to keep {LEGAL.product} running but don’t promise it will always be available or error-free. We may change or remove features. If we stop offering a paid plan, we’ll refund the unused part of any prepaid period.</p>
      </Clause>

      <Clause n={9} title="Disclaimers and liability">
        <p>The service is provided “as is”. To the extent the law allows, we disclaim implied warranties, and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. We aren’t liable for indirect losses such as lost profits or lost customers. Nothing in these terms limits liability that can’t be limited by law, or your statutory rights as a consumer.</p>
      </Clause>

      <Clause n={10} title="Ending these terms">
        <p>You can stop using {LEGAL.product} and delete your account at any time. We may suspend or end your access if you seriously or repeatedly break these terms; where practical we’ll warn you first and refund any unused prepaid period if we end it without cause.</p>
      </Clause>

      <Clause n={11} title="Law and changes to these terms">
        <p>These terms are governed by the laws of {LEGAL.country}, without affecting any mandatory consumer protections where you live. If we change these terms, we’ll update the date at the top and, for significant changes, email account holders before they apply.</p>
      </Clause>
    </LegalPage>
  );
}
