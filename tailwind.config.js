const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./app/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        card: v('card'),
        ink: v('ink'),
        mut: v('mut'),
        line: v('line'),
        accent: v('accent'),
        'accent-ink': v('accent-ink'),
        soft: v('soft'),
        danger: v('danger'),
      },
    },
  },
  plugins: [],
};
