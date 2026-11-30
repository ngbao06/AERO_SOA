// Query Stripe through Payment's targeted reconciliation endpoint.
// Defaults to dry-run; --resolve applies the service's documented recovery flow.
const paymentId = process.argv[2];
const resolve = process.argv.includes('--resolve');
const providerIntent = process.argv.find(arg => arg.startsWith('--intent='))?.slice('--intent='.length);
const providerAmount = process.argv.find(arg => arg.startsWith('--amount='))?.slice('--amount='.length);
const password = process.env.AERO_TEST_SEED_PASSWORD;
const base = process.env.AERO_TEST_BASE_URL || 'http://localhost';
if (!password || !paymentId) throw new Error('Usage: AERO_TEST_SEED_PASSWORD=... node reconcile-stripe-e2e.js <paymentId> [--resolve]');
if ((providerIntent || providerAmount) && (!/^pi_[A-Za-z0-9]+$/.test(providerIntent || '') || !/^\d+(?:\.\d{1,2})?$/.test(providerAmount || ''))) {
  throw new Error('Provider record needs --intent=pi_... and --amount=...');
}

async function main() {
  const login = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@aero.test', password }),
  });
  const loginBody = await login.json();
  if (!login.ok || loginBody.success === false) throw new Error(`Admin login: HTTP ${login.status}`);
  const cookies = login.headers.getSetCookie().map(line => line.split(';', 1)[0]);
  const cookie = cookies.join('; ');
  const csrf = cookies.find(line => line.startsWith('aero_csrf_token='))?.split('=', 2)[1];
  if (!cookie.includes('aero_access_token=') || !csrf) throw new Error('Missing admin auth/CSRF cookie');
  const response = await fetch(`${base}/api/v1/admin/payments/reconcile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ ...(providerIntent ? { providerRecords: [{ paymentId,
      providerTransactionId: providerIntent, amount: Number(providerAmount), status: 'COMPLETED' }] }
      : { paymentIds: [paymentId] }), autoResolve: resolve, completeExpired: false }),
  });
  const body = await response.json();
  if (!response.ok || body.success === false) throw new Error(`Reconciliation: HTTP ${response.status}, ${body.error?.code || 'UNKNOWN'}`);
  const report = body.data;
  console.log(JSON.stringify({ paymentId, mode: resolve ? 'resolve' : 'dry-run',
    checkedCount: report.checkedCount, recoveredCompletedCount: report.recoveredCompletedCount,
    discrepancyCount: report.discrepancyCount,
    items: (report.items || []).map(item => ({ dbStatus: item.dbStatus, gatewayStatus: item.gatewayStatus,
      outcome: item.outcome, discrepancyType: item.discrepancyType, resolved: item.resolved })) }, null, 2));
  if (report.checkedCount !== 1) process.exitCode = 2;
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
