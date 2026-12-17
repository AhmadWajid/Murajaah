import { HAMS_LETTERS } from './hams'

// A reference for written consonants, not a transcription of connected speech.
// https://alphabet.quranacademy.org/en/lesson/tajweed/letters-characteristics
// https://tilawa.ai/en/tajweed-rules/group/sifat/
export function consonants(text: string) {
  const normalized = text.replace(/[أإؤئ]/gu, 'ء')
  return [...new Set(normalized.match(/[ءبتثجحخدذرزسشصضطظعغفقكلمنهوي]/gu))]
}

export function qualities(letter: string) {
  const inSet = (letters: string) => letters.includes(letter)
  return [
    inSet(HAMS_LETTERS) ? ['Hams', 'الهمس', 'Breath flows, especially with sukoon.'] : ['Jahr', 'الجهر', 'Breath is held back.'],
    inSet('ءجدقطبكت') ? ['Shiddah', 'الشدة', 'The sound stops at the point of articulation.']
      : inSet('لنعمر') ? ['Tawassut', 'التوسط', 'The sound flows partially.']
      : ['Rakhawah', 'الرخاوة', 'The sound continues through the articulation.'],
    inSet('خصضغطقظ') ? ["Isti‘la", 'الاستعلاء', 'The back of the tongue rises.'] : ['Istifal', 'الاستفال', 'The back of the tongue generally stays low.'],
    inSet('صضطظ') ? ['Itbaq', 'الإطباق', 'The tongue draws close to the palate.'] : ['Infitah', 'الانفتاح', 'Space remains between tongue and palate.'],
    inSet('فرمنلب') ? ['Idhlaq', 'الإذلاق', 'Articulated easily with the tongue tip or lips.'] : ['Ismat', 'الإصمات', 'Outside the six letters of idhlaq.'],
    ...(inSet('صسز') ? [['Safeer', 'الصفير', 'A fine whistling sound accompanies the letter.']] : []),
    ...(inSet('قطبجد') ? [['Qalqalah', 'القلقلة', 'A brief echo when the letter is sakin.']] : []),
    ...(inSet('وي') ? [['Leen', 'اللين', 'Only when sakin after a fathah.']] : []),
    ...(inSet('لر') ? [['Inhiraf', 'الانحراف', 'The sound is redirected around the tongue.']] : []),
    ...(letter === 'ر' ? [['Takrir', 'التكرير', 'Keep the tongue tip from rolling repeatedly.']] : []),
    ...(letter === 'ش' ? [['Tafashshi', 'التفشي', 'Air spreads through the mouth.']] : []),
    ...(letter === 'ض' ? [['Istitalah', 'الاستطالة', 'The sound extends along the side of the tongue.']] : []),
    ...(inSet('من') ? [['Ghunnah', 'الغنة', 'A nasal quality whose duration depends on context.']] : []),
  ]
}
