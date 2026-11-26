import bcrypt from "bcryptjs"

const COST = 12

export const hashPassword = (password: string) => bcrypt.hash(password, COST)
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash)

// Compared against when the user doesn't exist so response time doesn't reveal it.
let dummyHash: Promise<string> | undefined
export const getDummyHash = () => (dummyHash ??= bcrypt.hash("not-a-real-password", COST))
