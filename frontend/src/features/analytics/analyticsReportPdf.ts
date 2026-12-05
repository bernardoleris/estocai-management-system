import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatCurrency, formatInteger } from '../../shared/formatters'
import type { AnalyticsChart, ProductWithoutSales, TopProductAnalytics } from '../../api/contracts'

interface AnalyticsReportData {
  sales: AnalyticsChart
  revenue: AnalyticsChart
  payments: AnalyticsChart
  topProducts: TopProductAnalytics[]
  productsWithoutSales: ProductWithoutSales[]
}

interface AnalyticsReportOptions {
  data: AnalyticsReportData
  companyName: string
  periodLabel: string
}

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const ink: [number, number, number] = [36, 51, 43]
const muted: [number, number, number] = [98, 112, 103]
const green: [number, number, number] = [24, 86, 67]
const line: [number, number, number] = [220, 229, 223]
const pageMargin = 16

function sum(values: number[]) {
  return values.reduce((total, value) => total + (Number(value) || 0), 0)
}

function dateParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  return Object.fromEntries(parts.map(({ type, value }) => [type, value])) as Record<string, string>
}

function largestPoint(chart: AnalyticsChart, formatValue: (value: number) => string) {
  let index = -1
  let value = 0
  chart.data.forEach((raw, currentIndex) => {
    const current = Number(raw) || 0
    if (current > value) {
      value = current
      index = currentIndex
    }
  })
  return index < 0 ? null : `${chart.labels[index]}: ${formatValue(value)}`
}

function addSection(document: jsPDF, title: string, startY: number) {
  let y = startY
  if (y > 258) {
    document.addPage()
    y = 20
  }
  document.setTextColor(...green)
  document.setFont('helvetica', 'bold')
  document.setFontSize(12)
  document.text(title, pageMargin, y)
  document.setDrawColor(...line)
  document.setLineWidth(0.3)
  document.line(pageMargin, y + 2.5, document.internal.pageSize.getWidth() - pageMargin, y + 2.5)
  return y + 5
}

function addTable(document: jsPDF, startY: number, head: string[], body: string[][]) {
  autoTable(document, {
    startY,
    margin: { left: pageMargin, right: pageMargin, bottom: 22 },
    head: [head],
    body,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3, textColor: ink, lineColor: line, lineWidth: 0.2, overflow: 'linebreak' },
    headStyles: { fillColor: [231, 241, 236], textColor: green, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [249, 251, 249] },
    rowPageBreak: 'avoid',
  })
  return (document as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY
}

function addFooter(document: jsPDF, generatedAt: string) {
  const pageCount = document.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page)
    const width = document.internal.pageSize.getWidth()
    const height = document.internal.pageSize.getHeight()
    document.setDrawColor(...line)
    document.line(pageMargin, height - 16, width - pageMargin, height - 16)
    document.setTextColor(...muted)
    document.setFont('helvetica', 'normal')
    document.setFontSize(7.5)
    document.text(`Gerado em ${generatedAt} · Uso gerencial`, pageMargin, height - 10)
    document.text(`Página ${page} de ${pageCount}`, width - pageMargin, height - 10, { align: 'right' })
  }
}

export function downloadAnalyticsReportPdf({ data, companyName, periodLabel }: AnalyticsReportOptions) {
  const document = new jsPDF({ format: 'a4', unit: 'mm' })
  const pageWidth = document.internal.pageSize.getWidth()
  const generatedAt = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
  }).format(new Date())
  const generatedDate = dateParts(new Date())
  const filenameDate = `${generatedDate.year}-${generatedDate.month}-${generatedDate.day}`
  const totalSales = sum(data.sales.data.map(Number))
  const totalRevenue = sum(data.revenue.data.map(Number))
  const averageTicket = totalSales > 0 ? totalRevenue / totalSales : 0
  const totalPaymentSales = sum(data.payments.data.map(Number))
  const unsoldUnits = data.productsWithoutSales.reduce((total, product) => total + product.quantity, 0)
  const topPaymentIndex = data.payments.data.reduce((top, raw, index, values) =>
    Number(raw) > Number(values[top] ?? 0) ? index : top, -1)

  document.setFillColor(...green)
  document.rect(0, 0, pageWidth, 42, 'F')
  document.setTextColor(255, 255, 255)
  document.setFont('helvetica', 'bold')
  document.setFontSize(18)
  document.text('Relatório de análises', pageMargin, 16)
  document.setFont('helvetica', 'normal')
  document.setFontSize(10)
  document.text(companyName || 'Empresa', pageMargin, 24, { maxWidth: pageWidth - pageMargin * 2 })
  document.setFontSize(8.5)
  document.text(`Período: ${periodLabel}`, pageMargin, 32)
  document.text(`Gerado em ${generatedAt}`, pageWidth - pageMargin, 32, { align: 'right' })

  let y = 52
  document.setTextColor(...ink)
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  document.text('Visão consolidada das vendas concluídas e da atividade dos produtos no período selecionado.', pageMargin, y, { maxWidth: pageWidth - pageMargin * 2 })
  y += 9

  y = addSection(document, 'Indicadores principais', y)
  y = addTable(document, y, ['Indicador', 'Resultado', 'Indicador', 'Resultado'], [
    ['Vendas concluídas', formatInteger.format(totalSales), 'Faturamento', formatCurrency.format(totalRevenue)],
    ['Ticket médio', formatCurrency.format(averageTicket), 'Produtos ativos sem venda', formatInteger.format(data.productsWithoutSales.length)],
  ]) + 10

  const insights: string[] = []
  const salesPeak = largestPoint(data.sales, (value) => `${formatInteger.format(value)} ${value === 1 ? 'venda' : 'vendas'}`)
  const revenuePeak = largestPoint(data.revenue, (value) => formatCurrency.format(value))
  if (salesPeak) insights.push(`Maior volume de vendas: ${salesPeak}.`)
  if (revenuePeak) insights.push(`Maior faturamento em um intervalo: ${revenuePeak}.`)
  if (data.topProducts[0]) insights.push(`Produto com maior saída: ${data.topProducts[0].productName}, com ${formatInteger.format(data.topProducts[0].totalSold)} unidades.`)
  if (topPaymentIndex >= 0 && totalPaymentSales > 0) {
    const paymentShare = Number(data.payments.data[topPaymentIndex]) / totalPaymentSales
    insights.push(`Forma de pagamento mais usada: ${data.payments.labels[topPaymentIndex]} (${percent.format(paymentShare)} das vendas).`)
  }
  if (data.productsWithoutSales.length) {
    insights.push(`${formatInteger.format(data.productsWithoutSales.length)} produtos ativos não tiveram venda no período e somam ${formatInteger.format(unsoldUnits)} unidades em estoque. Revise a exposição e a reposição desses itens.`)
  } else {
    insights.push('Todos os produtos ativos tiveram ao menos uma venda concluída no período.')
  }

  y = addSection(document, 'Leituras para apoiar decisões', y)
  y = addTable(document, y, ['O que observar'], insights.map((insight) => [insight])) + 10

  y = addSection(document, 'Vendas e faturamento ao longo do tempo', y)
  const trendRows = data.sales.labels.map((label, index) => [
    label,
    formatInteger.format(Number(data.sales.data[index]) || 0),
    formatCurrency.format(Number(data.revenue.data[index]) || 0),
  ])
  y = addTable(document, y, ['Intervalo', 'Vendas concluídas', 'Faturamento'], trendRows.length ? trendRows : [['Sem dados', '0', formatCurrency.format(0)]]) + 10

  y = addSection(document, 'Vendas por forma de pagamento', y)
  const paymentRows = data.payments.labels.map((label, index) => {
    const count = Number(data.payments.data[index]) || 0
    return [label, formatInteger.format(count), totalPaymentSales ? percent.format(count / totalPaymentSales) : percent.format(0)]
  }).sort((first, second) => Number(second[1].replace(/\D/g, '')) - Number(first[1].replace(/\D/g, '')))
  y = addTable(document, y, ['Forma de pagamento', 'Vendas', 'Participação'], paymentRows.length ? paymentRows : [['Sem vendas no período', '0', percent.format(0)]]) + 10

  y = addSection(document, 'Produtos mais vendidos', y)
  const topProductRows = data.topProducts.map((product, index) => [String(index + 1), product.productName, `${formatInteger.format(product.totalSold)} un.`])
  y = addTable(document, y, ['Posição', 'Produto', 'Unidades vendidas'], topProductRows.length ? topProductRows : [['—', 'Sem vendas no período', '0 un.']]) + 10

  y = addSection(document, 'Produtos ativos sem venda no período', y)
  const unsoldRows = data.productsWithoutSales.map((product) => [
    product.productName,
    `${formatInteger.format(product.quantity)} un.`,
    product.daysSinceLastSale === null ? 'Nunca vendido' : `${formatInteger.format(product.daysSinceLastSale)} dias`,
  ])
  addTable(document, y, ['Produto', 'Estoque atual', 'Dias desde a última venda'], unsoldRows.length ? unsoldRows : [['Todos os produtos ativos tiveram venda', '—', '—']])

  addFooter(document, generatedAt)
  document.save(`relatorio-analises-${filenameDate}.pdf`)
}
