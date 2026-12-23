import Svg, { G, Path } from 'react-native-svg';

/**
 * The logo's lettering as fixed shapes, 1000 units to the em with the baseline at 0,
 * so the app's typeface never changes it.
 */
export const LOGO_X = 'M129 9Q94 9 71 -10Q48 -29 44.5 -58Q41 -87 64 -117L276 -397L276 -314L70 -587Q47 -618 50.5 -647Q54 -676 77 -695Q100 -714 135 -714Q164 -714 186 -700Q208 -686 230 -655L379 -448L319 -448L469 -655Q491 -687 513 -700.5Q535 -714 564 -714Q600 -714 623 -695.5Q646 -677 649.5 -648Q653 -619 629 -587L422 -314L422 -397L634 -117Q658 -87 654.5 -58Q651 -29 628 -10Q605 9 569 9Q541 9 519 -4.5Q497 -18 474 -50L320 -263L378 -263L225 -50Q202 -18 180 -4.5Q158 9 129 9Z';
export const LOGO_NAME: { d: string; x: number }[] = [
  { x: 0, d: 'M156 9Q112 9 88 -15.5Q64 -40 64 -84L64 -612Q64 -657 88.5 -681Q113 -705 157 -705L403 -705Q523 -705 588.5 -646.5Q654 -588 654 -484Q654 -417 624.5 -367.5Q595 -318 539.5 -291.5Q484 -265 403 -265L411 -283L459 -283Q502 -283 535 -262.5Q568 -242 590 -200L640 -110Q656 -81 655 -53.5Q654 -26 633.5 -8.5Q613 9 574 9Q535 9 510.5 -7Q486 -23 467 -57L376 -224Q364 -246 345.5 -254.5Q327 -263 303 -263L248 -263L248 -84Q248 -40 225 -15.5Q202 9 156 9ZM248 -393L370 -393Q423 -393 451 -414Q479 -435 479 -479Q479 -521 451 -542.5Q423 -564 370 -564L248 -564L248 -393Z' },
  { x: 706, d: 'M236 11Q172 11 131 -12.5Q90 -36 69.5 -83Q49 -130 49 -202L49 -412Q49 -456 72 -478.5Q95 -501 138 -501Q181 -501 204 -478.5Q227 -456 227 -412L227 -197Q227 -161 242 -143Q257 -125 289 -125Q325 -125 348 -151Q371 -177 371 -220L371 -412Q371 -456 394 -478.5Q417 -501 460 -501Q503 -501 526 -478.5Q549 -456 549 -412L549 -81Q549 9 463 9Q421 9 398 -14Q375 -37 375 -81L375 -139L391 -90Q369 -41 329.5 -15Q290 11 236 11Z' },
  { x: 1307, d: 'M140 9Q98 9 75 -14Q52 -37 52 -81L52 -412Q52 -455 74.5 -478Q97 -501 139 -501Q181 -501 203 -478Q225 -455 225 -412L225 -365L214 -406Q238 -453 282.5 -478Q327 -503 384 -503Q443 -503 481 -480.5Q519 -458 538 -410.5Q557 -363 557 -291L557 -81Q557 -37 534 -14Q511 9 468 9Q425 9 402 -14Q379 -37 379 -81L379 -284Q379 -329 363.5 -348Q348 -367 318 -367Q278 -367 254 -341.5Q230 -316 230 -273L230 -81Q230 9 140 9Z' },
  { x: 1913, d: 'M140 9Q98 9 75 -14Q52 -37 52 -81L52 -412Q52 -455 74.5 -478Q97 -501 139 -501Q181 -501 203 -478Q225 -455 225 -412L225 -365L214 -406Q238 -453 282.5 -478Q327 -503 384 -503Q443 -503 481 -480.5Q519 -458 538 -410.5Q557 -363 557 -291L557 -81Q557 -37 534 -14Q511 9 468 9Q425 9 402 -14Q379 -37 379 -81L379 -284Q379 -329 363.5 -348Q348 -367 318 -367Q278 -367 254 -341.5Q230 -316 230 -273L230 -81Q230 9 140 9Z' },
  { x: 2519, d: LOGO_X },
];
const NAME_WIDTH = 3217;

export function LogoX({ size, color = '#fff' }: { size: number; color?: string }) {
  const unit = 1000 / size;
  const width = Math.ceil(size * 0.698);
  const up = Math.round(size * 1.011);
  const height = up + Math.round(size * 0.353);
  return (
    <Svg width={width} height={height} viewBox={`0 ${-up * unit} ${width * unit} ${height * unit}`} aria-label="RunnX">
      <Path d={LOGO_X} fill={color} />
    </Svg>
  );
}

/** The name in the logo's own lettering. */
export function LogoName({ size, lineHeight, spacing = 0, color = '#fff' }: { size: number; lineHeight: number; spacing?: number; color?: string }) {
  const unit = 1000 / size;
  const gap = spacing * unit;
  const width = NAME_WIDTH + gap * LOGO_NAME.length;
  const top = (lineHeight * unit - 1364) / 2 + 1011;
  return (
    <Svg width={width / unit} height={lineHeight} viewBox={`0 ${-top} ${width} ${lineHeight * unit}`} aria-label="RunnX">
      {LOGO_NAME.map(({ d, x }, i) => <G key={x} x={x + gap * i}><Path d={d} fill={color} /></G>)}
    </Svg>
  );
}
