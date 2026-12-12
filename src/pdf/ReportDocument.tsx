import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { PdfCategoryRow, PdfView } from './prepare';

const C = { text: '#0f172a', muted: '#64748b', line: '#e2e8f0', head: '#f1f5f9', primary: '#1d4ed8', income: '#15803d', expense: '#dc2626' } as const;
const s = StyleSheet.create({
  mini: { height: 5, backgroundColor: '#f1f5f9', borderRadius: 3, marginVertical: 1 },
  page: { fontFamily: 'Vazirmatn', fontSize: 9.5, padding: 36, paddingBottom: 54, color: C.text },
  header: { borderBottom: `2 solid ${C.primary}`, paddingBottom: 8, marginBottom: 12 },
  h1: { fontSize: 17, fontWeight: 700, textAlign: 'right' },
  meta: { fontSize: 8.5, color: C.muted, textAlign: 'right', marginTop: 3 },
  cards: { flexDirection: 'row-reverse', gap: 8, marginBottom: 6 },
  card: { flex: 1, border: `1 solid ${C.line}`, borderRadius: 8, padding: 8 },
  cardLabel: { textAlign: 'right', color: C.muted, fontSize: 8.5 },
  cardValue: { textAlign: 'right', fontSize: 13, fontWeight: 700, marginTop: 2 },
  note: { textAlign: 'right', fontSize: 8.5, color: C.muted, marginBottom: 6 },
  h2: { fontSize: 11.5, fontWeight: 700, textAlign: 'right', marginTop: 12, marginBottom: 5 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', borderBottom: `1 solid ${C.line}`, paddingVertical: 3.5 },
  head: { backgroundColor: C.head, fontWeight: 700 },
  cell: { textAlign: 'right', paddingHorizontal: 4 },
  track: { flex: 2, height: 6, backgroundColor: C.head, borderRadius: 3, marginHorizontal: 4 },
  empty: { textAlign: 'center', color: C.muted, marginVertical: 24, fontSize: 11 },
  footer: { position: 'absolute', bottom: 22, left: 0, right: 0, textAlign: 'center', fontSize: 8.5, color: C.muted },
});
const toneColor = { income: C.income, expense: C.expense, net: C.primary } as const;

function MiniBar({ pct, color }: { pct: number; color: string }) {
  return <View style={s.mini}><View style={{ width: `${pct}%`, height: 5, borderRadius: 3, backgroundColor: color }} /></View>;
}

function Bar({ pct, color }: { pct: number; color: string }) {
  return <View style={s.track}><View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: color }} /></View>;
}

function Categories({ title, rows, color }: { title: string; rows: PdfCategoryRow[]; color: string }) {
  if (rows.length === 0) return null;
  return (
    <View>
      <Text style={s.h2} minPresenceAhead={40}>{title}</Text>
      {rows.map((r, i) => (
        <View key={i} style={s.row} wrap={false}>
          <Text style={[s.cell, { flex: 3 }]}>{r.name}</Text>
          <Text style={[s.cell, { flex: 2.2 }]}>{r.amount}</Text>
          <Text style={[s.cell, { flex: 1.2 }]}>{r.share}</Text>
          <Text style={[s.cell, { flex: 0.9, color: C.muted }]}>{r.count} مورد</Text>
          <Bar pct={r.bar} color={color} />
        </View>
      ))}
    </View>
  );
}

const cols = [0.6, 1.5, 1, 4, 1.8, 2];

const A4_USABLE = 700; // points of content height per page after margins; deliberately conservative
const H = { header: 80, cards: 64, note: 18, section: 30, catRow: 22, monthRow: 22, stat: 18, listHead: 56, row: 22, empty: 70 };

/** Can the whole report share one page? Used to decide whether the transactions table gets its own page(s) so its repeated header never ends up alone at a page bottom. */
function fitsOnOnePage(v: PdfView): boolean {
  let h = H.header + H.cards + (v.futureNote ? H.note : 0);
  if (v.empty) return h + H.empty < A4_USABLE;
  if (v.months) h += H.section + H.monthRow * 13 + H.stat * v.statLines.length;
  for (const c of [v.income.rows, v.expense.rows]) if (c.length) h += H.section + H.catRow * c.length;
  return h + H.listHead + H.row * v.rows.length < A4_USABLE;
}

function Head({ view }: { view: PdfView }) {
  return (
    <>
      <View style={s.header}>
        <Text style={s.h1}>{view.title}</Text>
        <Text style={s.meta}>{view.periodLine} · {view.unitLine}</Text>
        <Text style={s.meta}>{view.generatedLine}</Text>
      </View>
      <View style={s.cards} wrap={false}>
        {view.summary.map((c) => (
          <View key={c.label} style={s.card}>
            <Text style={s.cardLabel}>{c.label}{c.count ? ` (${c.count} تراکنش)` : ''}</Text>
            <Text style={[s.cardValue, { color: toneColor[c.tone] }]}>{c.value}</Text>
          </View>
        ))}
      </View>
      {view.futureNote && <Text style={s.note}>{view.futureNote}</Text>}
    </>
  );
}

function Overview({ view }: { view: PdfView }) {
  return (
    <>
      {view.months && (
        <View>
          <Text style={s.h2} minPresenceAhead={60}>خلاصهٔ ماه‌ها</Text>
          <View style={[s.row, s.head]} wrap={false}>
            {['ماه', 'درآمد', 'هزینه', 'خالص'].map((h, i) => <Text key={h} style={[s.cell, { flex: [1.4, 2, 2, 2][i]! }]}>{h}</Text>)}
            <Text style={[s.cell, { flex: 2 }]}>نمودار</Text>
          </View>
          {view.months.map((m) => (
            <View key={m.label} style={s.row} wrap={false}>
              <Text style={[s.cell, { flex: 1.4 }]}>{m.label}</Text>
              {m.started ? (
                <>
                  <Text style={[s.cell, { flex: 2, color: C.income }]}>{m.income}</Text>
                  <Text style={[s.cell, { flex: 2, color: C.expense }]}>{m.expense}</Text>
                  <Text style={[s.cell, { flex: 2 }]}>{m.net}</Text>
                  <View style={{ flex: 2 }}>
                    <MiniBar pct={m.incomeBar} color={C.income} />
                    <MiniBar pct={m.expenseBar} color={C.expense} />
                  </View>
                </>
              ) : (
                <Text style={[s.cell, { flex: 8, color: C.muted }]}>هنوز شروع نشده</Text>
              )}
            </View>
          ))}
          {view.statLines.map((l) => <Text key={l} style={[s.note, { marginTop: 3 }]}>{l}</Text>)}
        </View>
      )}
      <Categories title="درآمد به تفکیک دسته" rows={view.income.rows} color={C.income} />
      <Categories title="هزینه به تفکیک دسته" rows={view.expense.rows} color={C.expense} />
    </>
  );
}

/** Rows per table page. react-pdf's layout cost grows faster than linearly with the children of one page (1000 rows in one flow took ~10 s,
 * 300 rows 1.5 s), so long tables are cut into pages of their own; each page repeats the header by construction. Rows are one line high (22 pt). */
const ROWS_PER_PAGE = 30;

function Transactions({ view, rows, first }: { view: PdfView; rows: PdfView['rows']; first: boolean }) {
  return (
    <>
      {first && <Text style={s.h2} minPresenceAhead={50}>فهرست تراکنش‌ها ({view.rows[view.rows.length - 1]!.n} مورد)</Text>}
      <View style={[s.row, s.head]} wrap={false}>
        {['#', 'تاریخ', 'نوع', 'دلیل', 'دسته', 'مبلغ'].map((h, i) => <Text key={h} style={[s.cell, { flex: cols[i]! }]}>{h}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.row} wrap={false}>
          <Text style={[s.cell, { flex: cols[0]!, color: C.muted }]}>{r.n}</Text>
          <Text style={[s.cell, { flex: cols[1]! }]}>{r.date}</Text>
          <Text style={[s.cell, { flex: cols[2]! }]}>{r.typeLabel}</Text>
          <Text style={[s.cell, { flex: cols[3]! }]}>{r.reason}{r.future ? '  (آینده)' : ''}</Text>
          <Text style={[s.cell, { flex: cols[4]! }]}>{r.category}</Text>
          <Text style={[s.cell, { flex: cols[5]!, fontWeight: 700, color: C[r.tone] }]}>{r.amount}</Text>
        </View>
      ))}
    </>
  );
}

const Footer = () => <Text style={s.footer} fixed render={({ pageNumber, totalPages }) => `صفحه ${toFa(pageNumber)} از ${toFa(totalPages)}`} />;

/** The report as a PDF. All text arrives pre-formatted in `view`; this file only lays it out (RTL, A4 portrait). */
export function ReportDocument({ view }: { view: PdfView }) {
  const meta = { title: view.title, language: 'fa', creator: 'حسابداری شخصی', producer: 'حسابداری شخصی' };
  if (view.empty) {
    return (
      <Document {...meta}><Page size="A4" style={s.page}><Head view={view} /><Text style={s.empty}>در این بازه تراکنشی ثبت نشده است</Text><Footer /></Page></Document>
    );
  }
  // Short report: one flow. Long report: the overview first, then the table on its own page(s), where a repeated (fixed) header always starts at the top.
  if (fitsOnOnePage(view)) {
    return (
      <Document {...meta}><Page size="A4" style={s.page}><Head view={view} /><Overview view={view} /><Transactions view={view} rows={view.rows} first /><Footer /></Page></Document>
    );
  }
  return (
    <Document {...meta}>
      <Page size="A4" style={s.page}><Head view={view} /><Overview view={view} /><Footer /></Page>
      {Array.from({ length: Math.ceil(view.rows.length / ROWS_PER_PAGE) }, (_, p) => (
        <Page key={p} size="A4" style={s.page}>
          <Transactions view={view} rows={view.rows.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE)} first={p === 0} />
          <Footer />
        </Page>
      ))}
    </Document>
  );
}

const toFa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!);
