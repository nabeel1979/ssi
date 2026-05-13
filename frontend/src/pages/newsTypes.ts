export type NewsArticle = {
  id: number
  title: string
  summary: string | null
  body: string | null
  images: string[]
  imageSlots: (string | null)[]
  publishedAt: string
  youtubeUrl: string | null
}
