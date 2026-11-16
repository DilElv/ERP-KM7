import { readFileSync, writeFileSync } from 'node:fs';

// Transform an exported workflow; credentials remain referenced by ID.
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node update-n8n-cash-workflow.mjs input.json output.json');
const workflows = JSON.parse(readFileSync(input, 'utf8'));
const columns = ['ID', 'JENIS', 'TANGGAL', 'KATEGORI', 'DESKRIPSI', 'NOMINAL', 'SUMBER', 'METODE', 'STATUS', 'PENDAPATAN', 'PENGELUARAN', 'PENDAPATAN_BERSIH', 'TRANSFER_MASUK', 'TRANSFER_KELUAR', 'SALDO_AKHIR', 'DITUTUP_PADA'];
for (const workflow of workflows) {
  for (const node of workflow.nodes) {
    if (node.type === 'n8n-nodes-base.code' && /^Code Kas /.test(node.name)) {
      node.parameters.jsCode = `return $input.all().flatMap(({ json }) => {
  const body = json.body ?? json;
  const rows = (body.rows ?? []).map(row => ({ json: {
    ID: row.transaction_id ?? row.transactionId ?? row.id,
    JENIS: row.kind, TANGGAL: row.tanggal, KATEGORI: row.kategori,
    DESKRIPSI: row.deskripsi, NOMINAL: row.nominal, SUMBER: row.sumber,
    METODE: row.metode, STATUS: row.status,
  }}));
  const summaries = body.summary ? [body.summary] : (body.summaries ?? []);
  return [...rows, ...summaries.filter(Boolean).map(s => ({ json: {
    ID: 'SUMMARY:' + s.ledgerId + ':' + s.date, JENIS: 'RINGKASAN',
    TANGGAL: s.date, KATEGORI: s.ledgerId, DESKRIPSI: 'Ringkasan kas ' + s.status,
    NOMINAL: s.netIncome, SUMBER: 'ERP', METODE: '', STATUS: s.status,
    PENDAPATAN: s.income, PENGELUARAN: s.expense, PENDAPATAN_BERSIH: s.netIncome,
    TRANSFER_MASUK: s.transferIn, TRANSFER_KELUAR: s.transferOut,
    SALDO_AKHIR: s.closingBalance ?? '', DITUTUP_PADA: s.closedAt ?? '',
  }}))];
});`;
    }
    if (node.type === 'n8n-nodes-base.googleSheets' && /^Append Kas /.test(node.name)) {
      node.parameters.operation = 'appendOrUpdate';
      node.parameters.columns = {
        mappingMode: 'defineBelow',
        value: Object.fromEntries(columns.map(column => [column, `={{ $json.${column} ?? "" }}`])),
        matchingColumns: ['ID'],
        schema: columns.map(id => ({ id, displayName: id, required: false, defaultMatch: id === 'ID', display: true, type: 'string', canBeUsedToMatch: true })),
        attemptToConvertTypes: false,
        convertFieldsToString: false,
      };
    }
  }
}
writeFileSync(output, JSON.stringify(workflows, null, 2));
console.log('Updated cash workflow: transaction ID upsert and daily summary snapshots.');
