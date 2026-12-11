---
# gstack: design-md-format=spec
name: TwistedVis Portfolio
description: A field-manual-inspired portfolio for Android platform, Linux, and defensive security work.
colors:
  primary: "#27342B"
  on-primary: "#F2EEE2"
  background: "#E9E5D8"
  surface: "#F2EEE2"
  text: "#171A17"
  text-muted: "#55594E"
  accent: "#A23818"
  line: "#AAA698"
typography:
  display:
    fontFamily: "Space Grotesk"
    fontWeight: 700
    fontSize: "clamp(3rem, 6.25vw, 7rem)"
    letterSpacing: "-0.085em"
  editorial:
    fontFamily: "Georgia"
    fontStyle: italic
  body:
    fontFamily: "Geist"
    fontSize: 1rem
    lineHeight: 1.6
  label:
    fontFamily: "System monospace"
    fontSize: 0.72rem
    letterSpacing: 0.085em
rounded:
  sm: 0px
  md: 0px
  lg: 0px
spacing:
  base: 8px
  section: "clamp(4.25rem, 9vw, 8rem)"
  contentMax: 1312px
motion:
  easing: "cubic-bezier(.2, .75, .25, 1)"
  duration: 220ms
---

## Composition

Pair the oversized introduction with a dark inspection plate that uses an illustrative circuit-board photograph. On narrow screens, place the project and résumé links before the trace. Use warm paper, square edges, fine rules, monospace labels, and italic serif accents.

Lead the work archive with Aerodactyl and give subsequent projects their own diagrams, descriptions, and evidence links. Keep the index next to the project list where space allows. The profile, toolkit, and contact sections use ruled layouts and schematics. The résumé carries the typography and palette into a printable document.

## Motion

Moving through the system trace places a reticle over the selected position on the board and updates the technical readout and its source link. Use short Motion animations for the reticle pulse and readout, and pause playback when the trace leaves view. Scrolling through Selected Work assembles each diagram in either direction and advances its ruled index. The full-page particle network moves behind both routes. Reduced motion keeps the diagrams, controls, and navigation available and the background static.
