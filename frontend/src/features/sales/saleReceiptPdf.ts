import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { CompanyReceiptData, Sale } from '../../api/contracts'
import { formatCurrency, formatDocument } from '../../shared/formatters'

const paymentLabels = { CASH: 'Dinheiro', PIX: 'Pix', CREDIT_CARD: 'Cartão de crédito', DEBIT_CARD: 'Cartão de débito' }
const statusLabels = { PENDING: 'Rascunho', COMPLETED: 'Concluída', CANCELED: 'Cancelada' }

function formatDate(value: string, timezone: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: timezone || 'America/Sao_Paulo',
  }).format(new Date(value))
}

function formatCompanyDocument(value: string | null) {
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (digits.length === 14) return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value
}

export function downloadSaleReceiptPdf(sale: Sale, company: CompanyReceiptData) {
  const document = new jsPDF({ format: 'a4', unit: 'mm' })
  const pageWidth = document.internal.pageSize.getWidth()
  const margin = 16
  const status = statusLabels[sale.status]
  const clientDocument = sale.clientDocumentNumber && sale.clientDocumentType
    ? formatDocument(sale.clientDocumentType, sale.clientDocumentNumber)
    : ''

  document.setFillColor(24, 54, 43)
  document.rect(0, 0, pageWidth, 44, 'F')
  document.setTextColor(255, 255, 255)
  document.setFont('helvetica', 'bold')
  document.setFontSize(17)
  document.text(company.tradeName || company.legalName || 'Empresa', margin, 14, { maxWidth: pageWidth * 0.53 })
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  document.text(company.legalName || company.tradeName || '', margin, 21)
  const companyDetails = [
    company.documentNumber ? `CPF/CNPJ: ${formatCompanyDocument(company.documentNumber)}` : '',
    company.phone ? `Telefone: ${company.phone}` : '',
    company.email || '',
    company.receiptAddress || '',
  ].filter(Boolean)
  if (companyDetails.length) document.text(companyDetails.join('  ·  '), margin, 28, { maxWidth: pageWidth - margin * 2 })
  document.setFont('helvetica', 'bold')
  document.setFontSize(10)
  document.text('COMPROVANTE COMERCIAL', pageWidth - margin, 14, { align: 'right' })
  document.setFont('helvetica', 'normal')
  document.setFontSize(7)
  document.text('NÃO É DOCUMENTO FISCAL', pageWidth - margin, 20, { align: 'right' })

  document.setTextColor(29, 41, 35)
  document.setFont('helvetica', 'bold')
  document.setFontSize(13)
  const title = sale.status === 'COMPLETED' ? 'Comprovante de venda' : sale.status === 'PENDING' ? 'Pré-venda pendente' : 'Registro de venda cancelada'
  document.text(title, margin, 55)

  document.setDrawColor(220, 229, 224)
  document.setFillColor(247, 250, 248)
  document.roundedRect(margin, 61, pageWidth - margin * 2, 28, 2, 2, 'FD')
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  const half = (pageWidth - margin * 2) / 2
  document.text(`Venda: #${sale.saleNumber ?? '—'}`, margin + 4, 69)
  document.text(`Situação: ${status}`, margin + half, 69)
  document.text(`Data: ${formatDate(sale.date, company.timezone)}`, margin + 4, 77)
  document.text(`Atendente: ${sale.adminName || sale.adminLogin || 'Não informado'}`, margin + half, 77, { maxWidth: half - 8 })

  document.setFont('helvetica', 'bold')
  document.setFontSize(9)
  document.text('CLIENTE', margin, 98)
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  document.text(sale.clientName || 'Consumidor não identificado', margin, 104)
  if (clientDocument) document.text(`${sale.clientDocumentType}: ${clientDocument}`, margin, 110)

  autoTable(document, {
    startY: clientDocument ? 116 : 112,
    margin: { left: margin, right: margin, bottom: 24 },
    head: [['Produto', 'Qtd.', 'Preço unitário', 'Desc. item', 'Total']],
    body: sale.items.map((item) => [
      item.productName,
      String(item.quantity),
      formatCurrency.format(item.unitPrice),
      formatCurrency.format(item.discount ?? 0),
      formatCurrency.format(item.subtotal),
    ]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 3, textColor: [39, 52, 45], lineColor: [222, 230, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [231, 241, 236], textColor: [24, 54, 43], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'center', cellWidth: 14 },
      2: { halign: 'right', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 25 },
      4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
    },
  })

  let y = (document as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120
  if (y > document.internal.pageSize.getHeight() - 68) {
    document.addPage()
    y = 20
  }
  y += 10
  const totalsX = pageWidth - margin - 68
  const valuesX = pageWidth - margin
  const itemSubtotal = sale.items.reduce((sum, item) => sum + item.subtotal, 0)
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  document.text('Subtotal dos itens', totalsX, y)
  document.text(formatCurrency.format(itemSubtotal), valuesX, y, { align: 'right' })
  y += 6
  document.text('Desconto na venda', totalsX, y)
  document.text(`- ${formatCurrency.format(sale.discount ?? 0)}`, valuesX, y, { align: 'right' })
  y += 8
  document.setDrawColor(24, 134, 108)
  document.setLineWidth(0.5)
  document.line(totalsX, y - 4, valuesX, y - 4)
  document.setFont('helvetica', 'bold')
  document.setFontSize(13)
  document.text('TOTAL', totalsX, y + 2)
  document.text(formatCurrency.format(sale.totalValue), valuesX, y + 2, { align: 'right' })
  y += 12
  document.setFont('helvetica', 'normal')
  document.setFontSize(9)
  document.text(`Pagamento: ${paymentLabels[sale.paymentMethod]}`, margin, y)
  if (sale.notes?.trim()) {
    y += 8
    document.setFont('helvetica', 'bold')
    const pageHeight = document.internal.pageSize.getHeight()
    const noteBottom = pageHeight - 24
    const noteLines = document.splitTextToSize(sale.notes.trim(), pageWidth - margin * 2) as string[]
    const lineHeight = 4.5
    if (y + 9 + lineHeight > noteBottom) {
      document.addPage()
      y = 20
    }
    document.text('Observações', margin, y)
    y += 5.5
    document.setFont('helvetica', 'normal')
    for (const line of noteLines) {
      if (y + lineHeight > noteBottom) {
        document.addPage()
        y = 20
        document.setFont('helvetica', 'bold')
        document.text('Observações (continuação)', margin, y)
        y += 5.5
        document.setFont('helvetica', 'normal')
      }
      document.text(line, margin, y)
      y += lineHeight
    }
  }

  const pageCount = document.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page)
    const height = document.internal.pageSize.getHeight()
    document.setDrawColor(220, 229, 224)
    document.line(margin, height - 17, pageWidth - margin, height - 17)
    document.setFont('helvetica', 'normal')
    document.setFontSize(7)
    document.setTextColor(100, 112, 105)
    document.text('Comprovante comercial. Não substitui NF-e, NFC-e ou outro documento fiscal.', margin, height - 11)
    document.text(`Página ${page} de ${pageCount}`, pageWidth - margin, height - 11, { align: 'right' })
  }

  document.save(`comprovante-venda-${sale.saleNumber ?? 'sem-numero'}.pdf`)
}
