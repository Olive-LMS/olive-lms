/** Where the browser keeps the chosen theme: `dark` or `light`. */
export const THEME_KEY = 'olive-theme'

/**
 * Puts the stored theme on `<html>`. The root layout runs it in `<head>`, so a
 * page is never painted in the wrong theme. Storage that cannot be read leaves
 * the page light.
 */
export const THEME_SCRIPT = `try{if(localStorage.getItem('${THEME_KEY}')==='dark')document.documentElement.classList.add('dark')}catch{}`
