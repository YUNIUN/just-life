import moodBad from '@/assets/mood/mood_bad.png'
import moodGood from '@/assets/mood/mood_good.png'
import moodGreat from '@/assets/mood/mood_great.png'
import moodTerrible from '@/assets/mood/mood_terrible.png'
import moodUnclear from '@/assets/mood/mood_unclear.png'

export const moods = {
  great: { src: moodGreat, label: '很好' },
  good: { src: moodGood, label: '不错' },
  unclear: { src: moodUnclear, label: '说不清楚' },
  bad: { src: moodBad, label: '较差' },
  terrible: { src: moodTerrible, label: '很差' },
} as const

export type Mood = keyof typeof moods
