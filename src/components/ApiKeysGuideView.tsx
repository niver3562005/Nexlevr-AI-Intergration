import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';

const ENV_EXAMPLE = `# .env (NEVER commit this file to GitHub)
OPENWEATHER_API_KEY=your_private_api_key_here
STRIPE_SECRET_KEY=sk_live_replace_me
DATABASE_URL=postgres://user:password@localhost:5432/app`;

const ENV_TEMPLATE_EXAMPLE = `# .env.example (SAFE to commit — placeholder values only)
OPENWEATHER_API_KEY="YOUR_OPENWEATHER_API_KEY"
STRIPE_SECRET_KEY="YOUR_STRIPE_SECRET_KEY"`;

const GITIGNORE_EXAMPLE = `# Environment secrets
.env
.env.local
.env.*.local
*.pem
*.key`;

const SERVER_PROXY_EXAMPLE = `// server.ts — keep private API keys strictly on the backend
import 'dotenv/config';
import express from 'express';

const app = express();

app.get('/api/weather', async (req, res) => {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server key not configured' });
  }
  const response = await fetch(\`https://api.example.com/data?appid=\${apiKey}\`);
  const data = await response.json();
  res.json(data);
});`;

interface Finding {
  severity: 'High' | 'Medium' | 'Pass';
  message: string;
}

function scanSnippetForSecrets(input: string): Finding[] {
  if (!input.trim()) return [];
  const findings: Finding[] = [];

  if (/sk_live_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z\-_]{20,}|ghp_[A-Za-z0-9]{20,}|xoxb-[0-9A-Za-z-]+/.test(input)) {
    findings.push({
      severity: 'High',
      message:
        'Detected a pattern matching a real API token (e.g. Stripe, Google, GitHub, or Slack key). Remove it from source code and rotate it immediately.',
    });
  }

  if (/(VITE_|NEXT_PUBLIC_|REACT_APP_)[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD)/i.test(input)) {
    findings.push({
      severity: 'Medium',
      message:
        'Client-exposed prefix detected (VITE_ / NEXT_PUBLIC_ / REACT_APP_). Anything with these prefixes is bundled into public browser JavaScript—move private keys to server-side process.env.',
    });
  }

  if (/const\s+[A-Z0-9_]*(KEY|SECRET|TOKEN)\s*=\s*['"][^'"]{8,}['"]/i.test(input)) {
    findings.push({
      severity: 'High',
      message:
        'Hardcoded secret string literal detected. Read secrets dynamically from process.env instead of hardcoding strings.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      severity: 'Pass',
      message:
        'No hardcoded secret tokens or client-bundle secret prefixes detected in this snippet.',
    });
  }

  return findings;
}

const FULL_GUIDE_MARKDOWN = `# API keys: how to store them safely

An API key is a credential that identifies your application and authorizes billing, data access, or rate limits. Treating API keys like passwords is one of the highest-leverage security habits in software engineering.

## 1. Store secrets in .env files (never in source code)
- Put real keys in a local \`.env\` file at the root of your project.
- Load them on the server using \`dotenv\` and \`process.env.YOUR_KEY\`.
- Commit a \`.env.example\` file containing **placeholder** values so teammates know which variable names are required without exposing real keys.
- Never place private API keys in frontend variables prefixed with \`VITE_\`, \`NEXT_PUBLIC_\`, or \`REACT_APP_\`—those get compiled into browser bundles anyone can inspect in DevTools. Instead, call your own backend \`/api/*\` route which reads \`process.env\` securely.

## 2. Never commit secrets to GitHub
- Add \`.env\`, \`.env.local\`, and \`.env.*.local\` to your \`.gitignore\` file **before** your first commit.
- Run \`git status\` and \`git diff --staged\` before every \`git commit\` to confirm no secret files or keys are staged.
- In production (Cloud Run, Vercel, GitHub Actions, Railway), inject secrets through the platform's encrypted Secrets / Environment Variables dashboard rather than uploading \`.env\` files.
- Enable GitHub Secret Scanning and Push Protection in repository settings so accidental commits are blocked automatically.

## 3. What to do if an API key leaks
1. **Revoke and rotate immediately**: Go to the API provider's dashboard, revoke/delete the exposed key, and generate a new one. Do not wait to clean Git history first—bots scan public GitHub commits within seconds.
2. **Audit usage and billing**: Check provider logs for unexpected traffic spikes, unknown IP addresses, or unauthorized actions, and set hard spending/rate limits.
3. **Update your local & production environments**: Replace the old key in \`.env\` and your hosting provider's secrets manager.
4. **Scrub Git history**: Removing a key in a new commit leaves the secret visible in old commits. Use \`git filter-repo\` (or BFG Repo-Cleaner) to purge the file or string from commit history, then force-push.
5. **Prevent recurrence**: Verify \`.gitignore\` covers \`.env*\` and add a pre-commit hook or secret scanner.
`;

export function ApiKeysGuideView() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sampleCode, setSampleCode] = useState(
    `const WEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;\n// Paste any snippet here to test for exposed keys or client prefixes`
  );

  const scanResults = useMemo(
    () => scanSnippetForSecrets(sampleCode),
    [sampleCode]
  );

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadGuide = () => {
    const blob = new Blob([FULL_GUIDE_MARKDOWN], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'api-keys-how-to-store-them-safely.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-8">
      {/* Editorial Guide Header */}
      <header className="bg-white border border-[#DDE3DF] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs text-slate-500">
            Security Handbook · Beginner Guide
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            API keys: how to store them safely
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            A practical field guide to storing credentials in{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              .env
            </code>{' '}
            files, keeping secrets out of GitHub, and responding fast if a key
            ever leaks.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadGuide}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0B1914] rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download Guide (.md)
        </button>
      </header>

      {/* Section 1: .env Files & Server Proxy */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            01. Use .env files and keep private keys off the browser
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            Never paste an API key directly into TypeScript or JavaScript files.
            Store secrets in a local{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">
              .env
            </code>{' '}
            file and read them on your backend via{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">
              process.env
            </code>
            . Frontend variables prefixed with{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">
              VITE_
            </code>{' '}
            or{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">
              NEXT_PUBLIC_
            </code>{' '}
            are shipped to every user&apos;s browser and must never hold private
            keys.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono text-slate-700">
                .env (Local only — ignored by Git)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(ENV_EXAMPLE, 'env')}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedKey === 'env' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 text-xs font-mono bg-[#0B1914] text-slate-100 overflow-x-auto">
              {ENV_EXAMPLE}
            </pre>
          </div>

          <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono text-slate-700">
                .env.example (Safe to commit to GitHub)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(ENV_TEMPLATE_EXAMPLE, 'env-ex')}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedKey === 'env-ex' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 text-xs font-mono bg-white text-slate-800 overflow-x-auto">
              {ENV_TEMPLATE_EXAMPLE}
            </pre>
          </div>
        </div>

        <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
            <span className="font-mono text-slate-700">
              server.ts — Safe server-side proxy pattern
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(SERVER_PROXY_EXAMPLE, 'proxy')}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedKey === 'proxy' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="p-3.5 text-xs font-mono bg-[#0B1914] text-slate-100 overflow-x-auto">
            {SERVER_PROXY_EXAMPLE}
          </pre>
        </div>
      </section>

      {/* Section 2: Never Committing Secrets to GitHub */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            02. Never commit secrets to GitHub
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            Automated crawlers monitor public GitHub repositories around the
            clock and harvest exposed API keys within seconds of a push. Protect
            your repository before you make your first commit.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono text-slate-700">.gitignore</span>
              <button
                type="button"
                onClick={() => void handleCopy(GITIGNORE_EXAMPLE, 'gitignore')}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedKey === 'gitignore' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 text-xs font-mono bg-white text-slate-800 overflow-x-auto">
              {GITIGNORE_EXAMPLE}
            </pre>
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-200 border border-[#DDE3DF] rounded-lg text-xs">
            <div className="p-3.5">
              <div className="font-semibold text-slate-900">
                1. Configure .gitignore before running git add
              </div>
              <p className="text-slate-600 mt-1">
                Verify <code className="font-mono">.env</code> is listed in{' '}
                <code className="font-mono">.gitignore</code> and confirm it does
                not appear in <code className="font-mono">git status</code>.
              </p>
            </div>
            <div className="p-3.5">
              <div className="font-semibold text-slate-900">
                2. Review git diff --staged on every commit
              </div>
              <p className="text-slate-600 mt-1">
                Inspect staged changes before pushing so accidental hardcoded
                tokens in config or test scripts never reach remote history.
              </p>
            </div>
            <div className="p-3.5">
              <div className="font-semibold text-slate-900">
                3. Enable GitHub Push Protection &amp; use hosting secret stores
              </div>
              <p className="text-slate-600 mt-1">
                Turn on Secret Scanning in GitHub Security settings and store
                production keys in Cloud Run, Vercel, or GitHub Actions Secrets.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: What to do if a key leaks */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              03. Incident response: what to do if an API key leaks
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
              Simply deleting the key in a follow-up commit does not fix a leak—the
              exposed string remains visible in your Git commit history. Follow
              this exact order of operations:
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-[#DDE3DF] rounded-lg">
          {[
            {
              step: 'Step 1 · Immediate',
              title: 'Revoke and rotate the leaked key first',
              body: 'Open your API provider dashboard (Google Cloud, Stripe, OpenAI, etc.) and revoke or delete the exposed key immediately. Generate a replacement key before touching Git history.',
            },
            {
              step: 'Step 2 · Within 10 minutes',
              title: 'Audit billing, quotas, and access logs',
              body: 'Check provider usage graphs and audit logs for unauthorized calls, unusual regions, or unexpected spend, and set hard monthly spending caps.',
            },
            {
              step: 'Step 3 · Deployment',
              title: 'Update .env and hosting secrets manager',
              body: 'Place the newly rotated key into your local .env file and update your production environment variables so your app recovers without downtime.',
            },
            {
              step: 'Step 4 · Repository cleanup',
              title: 'Purge the secret from Git commit history',
              body: 'Use git filter-repo (or BFG Repo-Cleaner) to remove the leaked file or token string across all historical commits, then force-push the cleaned branch.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-start"
            >
              <div className="md:col-span-3 text-xs font-mono font-semibold text-slate-500">
                {item.step}
              </div>
              <div className="md:col-span-9">
                <div className="text-sm font-semibold text-slate-900">
                  {item.title}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {item.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Interactive Pre-Commit Secret Checker */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#059669]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">
            04. Local Pre-Commit Snippet Checker
          </h2>
        </div>
        <p className="text-xs text-slate-600">
          Paste a code snippet or environment config below (checked strictly in
          your browser) to catch hardcoded tokens or accidental client-exposed
          key prefixes.
        </p>

        <textarea
          rows={4}
          value={sampleCode}
          onChange={(e) => setSampleCode(e.target.value)}
          className="w-full p-3 text-xs font-mono bg-slate-50 border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
        />

        <div className="space-y-2">
          {scanResults.map((finding, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                finding.severity === 'Pass'
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                  : finding.severity === 'Medium'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                  : 'bg-red-50/70 border-red-200 text-red-900'
              }`}
            >
              {finding.severity === 'Pass' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-semibold">{finding.severity}: </span>
                {finding.message}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
