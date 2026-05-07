import { categoryKeyFromLabel, getCategoryLabel } from '../data/farmCatalog'

export function todayInputValue() {
  return new Date().toISOString().slice(0, 10)
}

export function calculateTotal(quantity, rate) {
  const parsedQuantity = Number(quantity) || 0
  const parsedRate = Number(rate) || 0
  return roundMoney(parsedQuantity * parsedRate)
}

export function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-KE', {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

export function mediaTypeFromFile(file) {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  return 'other'
}

export function safeFileName(fileName) {
  return fileName
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
}

export function normalizeRemoteEntry(row) {
  return {
    id: row.id,
    entryDate: row.entry_date,
    category: row.category,
    item: row.item,
    itemType: row.item_type ?? '',
    activity: row.activity ?? '',
    quantity: Number(row.quantity) || 0,
    rate: Number(row.rate) || 0,
    totalCost: Number(row.total_cost) || calculateTotal(row.quantity, row.rate),
    vendor: row.vendor ?? '',
    remarks: row.remarks ?? '',
    notes: row.notes ?? '',
    createdAt: row.created_at,
    media: row.farm_entry_media ?? [],
  }
}

export function prepareEntryForExport(entry) {
  return {
    Date: entry.entryDate,
    Category: getCategoryLabel(entry.category),
    Item: entry.item,
    Type: entry.itemType,
    Activity: entry.activity,
    Quantity: entry.quantity,
    Rate: entry.rate,
    'Total Cost': entry.totalCost,
    Vendor: entry.vendor,
    Remarks: entry.remarks,
    Notes: entry.notes,
  }
}

export function entriesToCsv(entries) {
  const rows = entries.map(prepareEntryForExport)
  const headers = [
    'Date',
    'Category',
    'Item',
    'Type',
    'Activity',
    'Quantity',
    'Rate',
    'Total Cost',
    'Vendor',
    'Remarks',
    'Notes',
  ]

  const csvRows = [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(',')),
  ]

  return csvRows.join('\n')
}

export function entriesToJson(entries) {
  return JSON.stringify(entries.map(prepareEntryForExport), null, 2)
}

export function parseImportedText(text, fileName) {
  if (fileName.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text)
    if (!Array.isArray(parsed)) {
      throw new Error('JSON import must contain a list of entries.')
    }
    return parsed.map(normalizeImportRow)
  }

  return parseCsv(text).map(normalizeImportRow)
}

export function downloadTextFile(fileName, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function normalizeImportRow(row) {
  const quantity = Number(row.Quantity ?? row.quantity ?? 0) || 0
  const rate = Number(row.Rate ?? row.rate ?? 0) || 0

  return {
    entryDate: row.Date ?? row.entryDate ?? todayInputValue(),
    category: categoryKeyFromLabel(row.Category ?? row.category),
    item: row.Item ?? row.item ?? '',
    itemType: row.Type ?? row.itemType ?? row.item_type ?? '',
    activity: row.Activity ?? row.activity ?? '',
    quantity,
    rate,
    totalCost: calculateTotal(quantity, rate),
    vendor: row.Vendor ?? row.vendor ?? '',
    remarks: row.Remarks ?? row.remarks ?? '',
    notes: row.Notes ?? row.notes ?? '',
  }
}

function csvEscape(value) {
  const text = String(value ?? '')
  if (!/[",\n]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

function parseCsv(text) {
  const rows = []
  let row = []
  let value = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]

    if (char === '"' && inQuotes && next === '"') {
      value += '"'
      index += 1
    } else if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === ',' && !inQuotes) {
      row.push(value)
      value = ''
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') index += 1
      row.push(value)
      if (row.some((cell) => cell.trim() !== '')) rows.push(row)
      row = []
      value = ''
    } else {
      value += char
    }
  }

  row.push(value)
  if (row.some((cell) => cell.trim() !== '')) rows.push(row)

  const [headers = [], ...body] = rows
  return body.map((cells) =>
    headers.reduce((record, header, index) => {
      record[header.trim()] = cells[index]?.trim() ?? ''
      return record
    }, {}),
  )
}
