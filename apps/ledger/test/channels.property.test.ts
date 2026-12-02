// Fast-check counterexamples will be recorded here if properties fail.

import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { CHANNELS, POPULAR } from "../src/channels"

// Helper function to extract a parameter from a URL query string
function extractQueryParam(url: string, paramName: string): string | null {
  const queryIndex = url.indexOf("?")
  if (queryIndex === -1) return null
  
  const query = url.slice(queryIndex + 1)
  const parts = query.split("&")
  
  for (const part of parts) {
    const [key, value] = part.split("=")
    if (key === paramName) {
      return decodeURIComponent(value)
    }
  }
  return null
}

// Helper to extract digits from a phone string
function extractDigits(phone: string): string {
  return phone.replace(/\D/g, "")
}

describe("L2: Channel URL decodes cleanly", () => {
  const languages = fc.constantFrom("en", "es", "pt", "fr", "ar", "hi", "ur", "id", "sw", "zh")
  const names = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))
  const shops = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))
  const amounts = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))
  const phones = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => /^[0-9+\s\-()]*$/.test(s))
  const fullUnicodeText = fc.fullUnicodeString({ maxLength: 30 })

  it("8.1, 8.3: For channels with link, URL params decode to original text", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(CHANNELS)),
        phones,
        fullUnicodeText,
        (channelId, phone, text) => {
          const channel = CHANNELS[channelId]
          if (channel.link) {
            const url = channel.link(phone, text)
            if (url !== null) {
              // Determine the parameter name: "text" for most, "body" for sms and email
              const paramName = channelId === "sms" || channelId === "email" ? "body" : "text"
              const decodedText = extractQueryParam(url, paramName)
              expect(decodedText).equals(text, `URL param "${paramName}" should decode to original text`)
            }
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})

describe("L3: Phone digits preserved", () => {
  // Build phones from allowed characters as specified
  const phones = fc.stringOf(
    fc.constantFrom(..."0123456789+ -()".split(""))
  )

  it("8.3: whatsapp URL path after https://wa.me/ is exactly phone digits", () => {
    fc.assert(
      fc.property(
        phones,
        (phone) => {
          const waChannel = CHANNELS["whatsapp"]
          if (waChannel && waChannel.link) {
            const waUrl = waChannel.link(phone, "test")
            if (waUrl !== null) {
              // The whatsapp path after https://wa.me/ is exactly the digits of the phone
              const waMatch = waUrl.match(/^https:\/\/wa\.me\/([^?]*)\?text=.*$/)
              if (waMatch) {
                const phoneInUrl = waMatch[1]
                const expectedDigits = extractDigits(phone)
                expect(phoneInUrl).toBe(
                  expectedDigits,
                  `whatsapp URL path should be exactly the digits of the phone`
                )
              } else {
                throw new Error(`whatsapp URL does not match expected format: ${waUrl}`)
              }
            } else {
              throw new Error(`whatsapp link returned null for phone: ${phone}`)
            }
          }
        }
      ),
      { numRuns: 200 }
    )
  })

  it("8.3: sms URL phone part is '+' followed by digits or empty", () => {
    fc.assert(
      fc.property(
        phones,
        (phone) => {
          const smsChannel = CHANNELS["sms"]
          if (smsChannel && smsChannel.link) {
            const smsUrl = smsChannel.link(phone, "test")
            if (smsUrl !== null) {
              // Extract the part after sms: and before the separator (? or &)
              const smsMatch = smsUrl.match(/^sms:([^?&]*)([?&])body=.*$/)
              if (smsMatch) {
                const phoneInUrl = smsMatch[1]
                const separator = smsMatch[2]
                const expectedDigits = extractDigits(phone)
                
                // The sms phone part is exactly "+" followed by the digits, or empty when the phone has no digits
                if (expectedDigits.length === 0) {
                  expect(phoneInUrl).toBe("", `sms phone part should be empty when phone has no digits`)
                } else {
                  expect(phoneInUrl).toBe(
                    "+" + expectedDigits,
                    `sms phone part should be '+' followed by the digits of the phone`
                  )
                }
                
                // Verify separator is '?' or '&'
                expect(separator).toMatch(/^[?&]$/)
              } else {
                throw new Error(`sms URL does not match expected format: ${smsUrl}`)
              }
            } else {
              throw new Error(`sms link returned null for phone: ${phone}`)
            }
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})

describe("L4: Popular channels exist", () => {
  const languages = fc.constantFrom("en", "es", "pt", "fr", "ar", "hi", "ur", "id", "sw", "zh")

  it("8.1: Every popular channel id exists in CHANNELS", () => {
    fc.assert(
      fc.property(
        languages,
        (lang) => {
          const popular = POPULAR[lang]
          expect(popular.length).toBeGreaterThan(0)
          
          for (const channelId of popular) {
            expect(Object.keys(CHANNELS)).toContain(channelId)
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})

describe("L5: Fallback open URL", () => {
  const phones = fc.stringOf(
    fc.constantFrom(..."0123456789+ -()".split(""))
  )
  const texts = fc.string({ minLength: 1, maxLength: 30 })

  it("6.2, 8.2: Every channel with link returning null has an open URL", () => {
    fc.assert(
      fc.property(
        phones,
        texts,
        (phone, text) => {
          // For each channel, if link(phone, text) returns null, it must have an open URL
          for (const channelId of Object.keys(CHANNELS)) {
            const channel = CHANNELS[channelId]
            if (channel.link) {
              const url = channel.link(phone, text)
              if (url === null) {
                expect(channel.open).toBeDefined()
                expect(channel.open).not.toBe("")
              }
            }
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})
