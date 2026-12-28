/** A news section's name. Karnataka's cinema feed is Kannada films, so it says so there. */
export const newsName = (id: string, usual: string, second?: string | null, lang?: string) =>
  id === "cinema" && second === "kn" ? (lang === "kn" ? "ಕನ್ನಡ ಸಿನಿಮಾ" : "Kannada cinema") : usual;
