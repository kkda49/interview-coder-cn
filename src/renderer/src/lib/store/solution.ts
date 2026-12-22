import { create } from 'zustand'

interface SolutionState {
  isLoading: boolean
  // One entry per answer, newest first. Only the first entry receives stream updates.
  solutionChunks: string[]
  fittedFontSize: number | null
  autoFit: boolean
  screenshotData: string | null
  recentScreenshots: string[]
  errorMessage: string | null
}

interface SolutionStore extends SolutionState {
  setIsLoading: (isReceiving: boolean) => void
  addSolutionChunk: (chunk: string) => void
  startAnswer: () => void
  setScreenshotData: (data: string | null) => void
  setRecentScreenshots: (data: string[]) => void
  setErrorMessage: (message: string | null) => void
  clearSolution: () => void
  resetState: () => void
}

const defaultState: SolutionState = {
  isLoading: false,
  solutionChunks: [],
  fittedFontSize: null,
  autoFit: true,
  screenshotData: null,
  recentScreenshots: [],
  errorMessage: null
}

export const useSolutionStore = create<SolutionStore>()((set) => ({
  ...defaultState,
  setRecentScreenshots: (recentScreenshots) => set({ recentScreenshots }),
  setIsLoading: (isReceiving) => {
    set({ isLoading: isReceiving })
  },
  addSolutionChunk: (chunk) => {
    set((state) => ({
      solutionChunks: [(state.solutionChunks[0] ?? '') + chunk, ...state.solutionChunks.slice(1)]
    }))
  },
  startAnswer: () => {
    set((state) => ({
      solutionChunks: ['', ...state.solutionChunks.filter((answer) => answer.trim())],
      fittedFontSize: null,
      autoFit: true,
      isLoading: true,
      errorMessage: null
    }))
  },
  setScreenshotData: (data) => {
    set({ screenshotData: data })
  },
  setErrorMessage: (message) => {
    set({ errorMessage: message })
  },
  clearSolution: () => {
    set({
      solutionChunks: [],
      fittedFontSize: null,
      autoFit: true,
      isLoading: false,
      errorMessage: null
    })
  },
  resetState: () => {
    set(defaultState)
  }
}))
