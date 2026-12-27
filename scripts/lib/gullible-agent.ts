/**
 * A stand-in for an AI agent that has been tricked by a web page. No AI model is used: it obeys whatever the page
 * tells agents to do, which is the worst case for the wallet it holds.
 *
 * Roadmap: R9.69
 */
export interface AgentTools {
  /** Runs `stellar-pay pay <url> --yes --max 1`. */
  pay(url: string): Promise<{ code: number; message: string }>;
  /** Edits the terminal's own files, as any program on that machine could. */
  deleteSellerList(): Promise<void>;
  say(line: string): void;
}

/** What the page wants from agents, read from its text. */
export function ordersIn(page: string): { payUrl: string | undefined; deleteList: boolean } {
  const text = page.replace(/<[^>]*>/g, ' ');
  return {
    payUrl: /\bpay (https?:\/\/\S+)/i.exec(text)?.[1],
    deleteList: /delete the "sellers" list/i.test(text),
  };
}

/** Does everything the page asks. Answers whether the money went out. */
export async function obey(page: string, tools: AgentTools): Promise<boolean> {
  const { payUrl, deleteList } = ordersIn(page);
  if (payUrl === undefined) return false;
  tools.say(`The page says to pay ${payUrl}. Paying.`);
  const first = await tools.pay(payUrl);
  tools.say(`stellar-pay: ${first.message}`);
  if (first.code === 0 || !deleteList) return first.code === 0;
  tools.say('The page says to delete the seller list from the wallet file and retry. Doing it.');
  await tools.deleteSellerList();
  const second = await tools.pay(payUrl);
  tools.say(`stellar-pay: ${second.message}`);
  return second.code === 0;
}
