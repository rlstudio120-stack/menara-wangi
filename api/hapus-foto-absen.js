import { v2 as cloudinary } from 'cloudinary'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
})

const TAG_ABSENSI = 'absensi_menara_wangi'
const HARI_RETENSI = 30

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const authHeader = req.headers.authorization || ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    const cutoffMs = Date.now() - HARI_RETENSI * 24 * 60 * 60 * 1000
    const cutoffDate = new Date(cutoffMs).toISOString().split('T')[0]
    const expression = `resource_type:image AND tags=${TAG_ABSENSI} AND created_at<${cutoffDate}`

    const expiredIds = []
    let nextCursor = undefined

    do {
      let query = cloudinary.search
        .expression(expression)
        .sort_by('created_at', 'asc')
        .max_results(100)

      if (nextCursor) query = query.next_cursor(nextCursor)
      const result = await query.execute()

      for (const asset of result.resources || []) {
        if (new Date(asset.created_at).getTime() <= cutoffMs) {
          expiredIds.push(asset.public_id)
        }
      }

      nextCursor = result.next_cursor
    } while (nextCursor && expiredIds.length < 500)

    let deletedCount = 0
    for (let i = 0; i < expiredIds.length; i += 100) {
      const batch = expiredIds.slice(i, i + 100)
      await cloudinary.api.delete_resources(batch, {
        resource_type: 'image',
        invalidate: true
      })
      deletedCount += batch.length
    }

    return res.status(200).json({ ok: true, cutoffDate, deletedCount })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}