module.exports = {
  plugins: {
    tailwindcss: {},
    [require.resolve('./config/marketing-styles.cjs')]: {},
    autoprefixer: {},
  },
};
