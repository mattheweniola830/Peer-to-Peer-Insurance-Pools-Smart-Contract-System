;; Premium Calculator Contract
;; Handles risk assessment and premium calculation

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant ERR-NOT-AUTHORIZED (err u200))
(define-constant ERR-INVALID-INPUT (err u201))
(define-constant ERR-POOL-NOT-FOUND (err u202))
(define-constant ERR-CALCULATION-ERROR (err u203))

;; Base premium multiplier (100 = 1.0x)
(define-constant BASE-MULTIPLIER u100)
(define-constant MAX-RISK-SCORE u1000)

;; Data Variables
(define-data-var base-premium-rate uint u100) ;; Base rate per coverage unit

;; Data Maps
(define-map risk-factors
  { factor-name: (string-ascii 30) }
  {
    weight: uint,
    min-value: uint,
    max-value: uint,
    active: bool
  }
)

(define-map pool-risk-profiles
  { pool-id: uint }
  {
    base-risk-score: uint,
    total-claims: uint,
    claims-ratio: uint,
    last-updated: uint
  }
)

(define-map member-risk-profiles
  { pool-id: uint, member: principal }
  {
    age: uint,
    risk-score: uint,
    claims-history: uint,
    premium-multiplier: uint,
    last-assessment: uint
  }
)

;; Public Functions

(define-public (set-risk-factor
  (factor-name (string-ascii 30))
  (weight uint)
  (min-value uint)
  (max-value uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (> weight u0) ERR-INVALID-INPUT)
    (asserts! (<= weight u100) ERR-INVALID-INPUT)
    (asserts! (< min-value max-value) ERR-INVALID-INPUT)

    (map-set risk-factors
      { factor-name: factor-name }
      {
        weight: weight,
        min-value: min-value,
        max-value: max-value,
        active: true
      }
    )

    (ok true)
  )
)

(define-public (update-member-risk-profile
  (pool-id uint)
  (member principal)
  (age uint)
  (claims-history uint))
  (let ((risk-score (calculate-individual-risk-score age claims-history)))
    (asserts! (> age u0) ERR-INVALID-INPUT)
    (asserts! (<= age u120) ERR-INVALID-INPUT)

    (map-set member-risk-profiles
      { pool-id: pool-id, member: member }
      {
        age: age,
        risk-score: risk-score,
        claims-history: claims-history,
        premium-multiplier: (calculate-premium-multiplier risk-score),
        last-assessment: block-height
      }
    )

    (ok risk-score)
  )
)

(define-public (calculate-premium
  (pool-id uint)
  (member principal)
  (coverage-amount uint))
  (let ((member-profile (unwrap! (map-get? member-risk-profiles { pool-id: pool-id, member: member }) ERR-INVALID-INPUT))
        (pool-profile (default-to
          { base-risk-score: u100, total-claims: u0, claims-ratio: u0, last-updated: u0 }
          (map-get? pool-risk-profiles { pool-id: pool-id })))
        (base-premium (/ (* coverage-amount (var-get base-premium-rate)) u10000))
        (individual-multiplier (get premium-multiplier member-profile))
        (pool-multiplier (calculate-pool-multiplier (get claims-ratio pool-profile))))

    (asserts! (> coverage-amount u0) ERR-INVALID-INPUT)

    (let ((final-premium (/ (* (* base-premium individual-multiplier) pool-multiplier) u10000)))
      (ok final-premium)
    )
  )
)

(define-public (update-pool-risk-profile
  (pool-id uint)
  (total-claims uint)
  (total-premiums uint))
  (let ((claims-ratio (if (> total-premiums u0)
                        (/ (* total-claims u100) total-premiums)
                        u0)))

    (map-set pool-risk-profiles
      { pool-id: pool-id }
      {
        base-risk-score: (calculate-pool-risk-score claims-ratio),
        total-claims: total-claims,
        claims-ratio: claims-ratio,
        last-updated: block-height
      }
    )

    (ok claims-ratio)
  )
)

;; Read-only Functions

(define-read-only (get-risk-factor (factor-name (string-ascii 30)))
  (map-get? risk-factors { factor-name: factor-name })
)

(define-read-only (get-member-risk-profile (pool-id uint) (member principal))
  (map-get? member-risk-profiles { pool-id: pool-id, member: member })
)

(define-read-only (get-pool-risk-profile (pool-id uint))
  (map-get? pool-risk-profiles { pool-id: pool-id })
)

(define-read-only (get-base-premium-rate)
  (var-get base-premium-rate)
)

;; Private Functions

(define-private (calculate-individual-risk-score (age uint) (claims-history uint))
  (let ((age-factor (if (<= age u25) u150
                      (if (<= age u40) u100
                        (if (<= age u60) u120
                          u140))))
        (claims-factor (+ u100 (* claims-history u20))))
    ;; replaced min function with if statement since Clarity doesn't have built-in min
    (if (<= (+ age-factor claims-factor) MAX-RISK-SCORE)
        (+ age-factor claims-factor)
        MAX-RISK-SCORE)
  )
)

(define-private (calculate-premium-multiplier (risk-score uint))
  (+ BASE-MULTIPLIER (/ (* risk-score u50) u100))
)

(define-private (calculate-pool-multiplier (claims-ratio uint))
  (+ BASE-MULTIPLIER (/ claims-ratio u2))
)

(define-private (calculate-pool-risk-score (claims-ratio uint))
  (+ u100 claims-ratio)
)
