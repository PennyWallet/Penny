/** The package ships no types; this is the one call the CLI makes. */
declare module 'qrcode-terminal' {
  const qrcode: {
    generate(text: string, options: { small: boolean }, done: (qr: string) => void): void;
  };
  export default qrcode;
}
