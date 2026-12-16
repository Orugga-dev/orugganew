// Ejecutar `npm run build:css` y commitear assets/css/tailwind.css
// cada vez que se agreguen o cambien clases de Tailwind en el HTML/JS.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './es/**/*.html',
    './en/**/*.html',
    './partials/**/*.html',
    './404.html',
    './assets/js/**/*.js',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial'],
      },
    },
  },
  plugins: [],
};
