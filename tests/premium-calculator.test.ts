import { describe, it, expect, beforeEach } from "vitest"

describe("Premium Calculator Contract", () => {
  let premiumCalculator
  let accounts
  
  beforeEach(() => {
    premiumCalculator = {
      basePremiumRate: 100,
      riskFactors: new Map(),
      poolRiskProfiles: new Map(),
      memberRiskProfiles: new Map(),
    }
    
    accounts = {
      deployer: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      alice: "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5",
      bob: "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG",
    }
    
    // Initialize default risk factors
    setRiskFactor("age", 30, 18, 80)
    setRiskFactor("claims-history", 25, 0, 10)
    setRiskFactor("location", 20, 1, 5)
  })
  
  describe("Risk Factor Management", () => {
    it("should set risk factors correctly", () => {
      const result = setRiskFactor("health-score", 40, 1, 10)
      
      expect(result.success).toBe(true)
      expect(premiumCalculator.riskFactors.get("health-score")).toMatchObject({
        weight: 40,
        minValue: 1,
        maxValue: 10,
        active: true,
      })
    })
    
    it("should reject invalid risk factor parameters", () => {
      const result1 = setRiskFactor("invalid", 0, 1, 10) // zero weight
      const result2 = setRiskFactor("invalid", 150, 1, 10) // weight > 100
      const result3 = setRiskFactor("invalid", 50, 10, 5) // min > max
      
      expect(result1.success).toBe(false)
      expect(result2.success).toBe(false)
      expect(result3.success).toBe(false)
    })
    
    it("should retrieve risk factors", () => {
      const riskFactor = getRiskFactor("age")
      
      expect(riskFactor).toMatchObject({
        weight: 30,
        minValue: 18,
        maxValue: 80,
        active: true,
      })
    })
  })
  
  describe("Member Risk Profile Management", () => {
    it("should update member risk profile", () => {
      const result = updateMemberRiskProfile(1, accounts.alice, 35, 2)
      
      expect(result.success).toBe(true)
      expect(result.riskScore).toBeGreaterThan(0)
      
      const profile = getMemberRiskProfile(1, accounts.alice)
      expect(profile).toMatchObject({
        age: 35,
        claimsHistory: 2,
        riskScore: expect.any(Number),
        premiumMultiplier: expect.any(Number),
      })
    })
    
    it("should reject invalid age values", () => {
      const result1 = updateMemberRiskProfile(1, accounts.alice, 0, 1)
      const result2 = updateMemberRiskProfile(1, accounts.alice, 150, 1)
      
      expect(result1.success).toBe(false)
      expect(result2.success).toBe(false)
    })
    
    it("should calculate risk scores based on age and claims history", () => {
      const youngLowRisk = updateMemberRiskProfile(1, accounts.alice, 25, 0)
      const oldHighRisk = updateMemberRiskProfile(1, accounts.bob, 65, 5)
      
      expect(youngLowRisk.riskScore).toBeLessThan(oldHighRisk.riskScore)
    })
  })
  
  describe("Premium Calculation", () => {
    beforeEach(() => {
      // Set up member risk profiles
      updateMemberRiskProfile(1, accounts.alice, 30, 1)
      updateMemberRiskProfile(1, accounts.bob, 50, 3)
      
      // Set up pool risk profile
      updatePoolRiskProfile(1, 5000, 50000) // 10% claims ratio
    })
    
    it("should calculate premiums based on coverage amount", () => {
      const premium1 = calculatePremium(1, accounts.alice, 10000)
      const premium2 = calculatePremium(1, accounts.alice, 20000)
      
      expect(premium1.success).toBe(true)
      expect(premium2.success).toBe(true)
      expect(premium2.amount).toBeGreaterThan(premium1.amount)
    })
    
    it("should apply individual risk multipliers", () => {
      const lowRiskPremium = calculatePremium(1, accounts.alice, 10000)
      const highRiskPremium = calculatePremium(1, accounts.bob, 10000)
      
      expect(lowRiskPremium.success).toBe(true)
      expect(highRiskPremium.success).toBe(true)
      expect(highRiskPremium.amount).toBeGreaterThan(lowRiskPremium.amount)
    })
    
    it("should apply pool risk multipliers", () => {
      // Create a high-risk pool
      updatePoolRiskProfile(2, 20000, 50000) // 40% claims ratio
      updateMemberRiskProfile(2, accounts.alice, 30, 1)
      
      const normalPoolPremium = calculatePremium(1, accounts.alice, 10000)
      const highRiskPoolPremium = calculatePremium(2, accounts.alice, 10000)
      
      expect(normalPoolPremium.success).toBe(true)
      expect(highRiskPoolPremium.success).toBe(true)
      expect(highRiskPoolPremium.amount).toBeGreaterThan(normalPoolPremium.amount)
    })
    
    it("should reject zero coverage amounts", () => {
      const result = calculatePremium(1, accounts.alice, 0)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
    
    it("should require member risk profile for calculation", () => {
      const result = calculatePremium(1, accounts.deployer, 10000) // No profile set
      
      expect(result.success).toBe(false)
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
  })
  
  describe("Pool Risk Profile Management", () => {
    it("should update pool risk profiles", () => {
      const result = updatePoolRiskProfile(1, 10000, 100000)
      
      expect(result.success).toBe(true)
      expect(result.claimsRatio).toBe(10) // 10%
      
      const profile = getPoolRiskProfile(1)
      expect(profile).toMatchObject({
        baseRiskScore: expect.any(Number),
        totalClaims: 10000,
        claimsRatio: 10,
        lastUpdated: expect.any(Number),
      })
    })
    
    it("should handle zero premiums correctly", () => {
      const result = updatePoolRiskProfile(1, 5000, 0)
      
      expect(result.success).toBe(true)
      expect(result.claimsRatio).toBe(0)
    })
    
    it("should calculate claims ratios correctly", () => {
      const result1 = updatePoolRiskProfile(1, 25000, 100000) // 25%
      const result2 = updatePoolRiskProfile(2, 5000, 50000) // 10%
      
      expect(result1.claimsRatio).toBe(25)
      expect(result2.claimsRatio).toBe(10)
    })
  })
  
  // Helper functions for testing
  function setRiskFactor(factorName, weight, minValue, maxValue) {
    if (weight <= 0 || weight > 100) {
      return { success: false, error: "ERR-INVALID-INPUT" }
    }
    if (minValue >= maxValue) {
      return { success: false, error: "ERR-INVALID-INPUT" }
    }
    
    premiumCalculator.riskFactors.set(factorName, {
      weight,
      minValue,
      maxValue,
      active: true,
    })
    
    return { success: true }
  }
  
  function getRiskFactor(factorName) {
    return premiumCalculator.riskFactors.get(factorName)
  }
  
  function updateMemberRiskProfile(poolId, member, age, claimsHistory) {
    if (age <= 0 || age > 120) {
      return { success: false, error: "ERR-INVALID-INPUT" }
    }
    
    const riskScore = calculateIndividualRiskScore(age, claimsHistory)
    const premiumMultiplier = calculatePremiumMultiplier(riskScore)
    
    premiumCalculator.memberRiskProfiles.set(`${poolId}-${member}`, {
      age,
      claimsHistory,
      riskScore,
      premiumMultiplier,
      lastAssessment: Date.now(),
    })
    
    return { success: true, riskScore }
  }
  
  function getMemberRiskProfile(poolId, member) {
    return premiumCalculator.memberRiskProfiles.get(`${poolId}-${member}`)
  }
  
  function updatePoolRiskProfile(poolId, totalClaims, totalPremiums) {
    const claimsRatio = totalPremiums > 0 ? Math.floor((totalClaims * 100) / totalPremiums) : 0
    const baseRiskScore = calculatePoolRiskScore(claimsRatio)
    
    premiumCalculator.poolRiskProfiles.set(poolId, {
      baseRiskScore,
      totalClaims,
      claimsRatio,
      lastUpdated: Date.now(),
    })
    
    return { success: true, claimsRatio }
  }
  
  function getPoolRiskProfile(poolId) {
    return premiumCalculator.poolRiskProfiles.get(poolId)
  }
  
  function calculatePremium(poolId, member, coverageAmount) {
    if (coverageAmount <= 0) {
      return { success: false, error: "ERR-INVALID-INPUT" }
    }
    
    const memberProfile = premiumCalculator.memberRiskProfiles.get(`${poolId}-${member}`)
    if (!memberProfile) {
      return { success: false, error: "ERR-INVALID-INPUT" }
    }
    
    const poolProfile = premiumCalculator.poolRiskProfiles.get(poolId) || {
      baseRiskScore: 100,
      totalClaims: 0,
      claimsRatio: 0,
      lastUpdated: 0,
    }
    
    const basePremium = Math.floor((coverageAmount * premiumCalculator.basePremiumRate) / 10000)
    const individualMultiplier = memberProfile.premiumMultiplier
    const poolMultiplier = calculatePoolMultiplier(poolProfile.claimsRatio)
    
    const finalPremium = Math.floor((basePremium * individualMultiplier * poolMultiplier) / 10000)
    
    return { success: true, amount: finalPremium }
  }
  
  function calculateIndividualRiskScore(age, claimsHistory) {
    let ageFactor = 100
    if (age <= 25) ageFactor = 150
    else if (age <= 40) ageFactor = 100
    else if (age <= 60) ageFactor = 120
    else ageFactor = 140
    
    const claimsFactor = 100 + claimsHistory * 20
    return Math.min(ageFactor + claimsFactor, 1000)
  }
  
  function calculatePremiumMultiplier(riskScore) {
    return 100 + Math.floor((riskScore * 50) / 100)
  }
  
  function calculatePoolMultiplier(claimsRatio) {
    return 100 + Math.floor(claimsRatio / 2)
  }
  
  function calculatePoolRiskScore(claimsRatio) {
    return 100 + claimsRatio
  }
})
