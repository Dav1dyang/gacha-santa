// Friendly party addresses like cozy-otter-mochi-42.
// 50 adjectives x 96 x 95 nouns x 100 numbers is about 45 million combinations: easy to read out loud,
// and too many to stumble on (the API also slows down anyone who tries address after address). The address only lets someone see the sign-up list and join before the draw;
// who drew whom is protected separately by each person's long private key.
import crypto from 'node:crypto';

const ADJ = 'jolly cozy snowy merry frosty sparkly sleepy toasty fuzzy minty sugary twinkly bouncy cheery comfy dreamy fluffy giggly glowy happy jazzy lucky mellow nifty peppy plucky puffy quirky rosy shiny silly snug sunny tiny wiggly zippy breezy bubbly chilly crispy dandy fancy gentle golden humble kind lively mighty perky swift'.split(' ');
const NOUN = 'otter penguin mochi mitten cocoa sled yeti pudding biscuit noodle tofu peach walrus puffin reindeer snowman cookie candle scarf sweater pinecone acorn badger beaver bunny cricket donut dumpling falcon ferret firefly gecko gopher hamster hedgehog igloo jellybean kettle kitten koala lantern lemur llama magpie mango maple marmot moose muffin narwhal nutmeg orca owl panda parsnip pebble pickle pigeon pony popcorn pretzel pumpkin quokka raccoon radish ribbon robin sardine seal sparrow sprout squid taffy teapot toast toffee truffle tulip turnip turtle waffle wombat yam yak zebra bagel bao boba taro yuzu matcha dango plum fig clover comet'.split(' ');

const pick = (list) => list[crypto.randomInt(list.length)];
export function partySlug() {
  const a = pick(NOUN);
  let b = pick(NOUN);
  while (b === a) b = pick(NOUN);
  return `${pick(ADJ)}-${a}-${b}-${String(crypto.randomInt(100)).padStart(2, '0')}`;
}
export const SLUG_PATTERN = /^[a-z]{2,10}(-[a-z]{2,10}){2}-[0-9]{2}$/;
export const WORD_COUNTS = { adjectives: ADJ.length, nouns: NOUN.length };
