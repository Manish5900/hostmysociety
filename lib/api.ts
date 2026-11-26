import { unstable_rethrow } from "next/navigation"
import { NextResponse } from "next/server"
import { z } from "zod"

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string[] | undefined>
  ) {
    super(message)
  }
}

export const json = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init)

/** Standard list response: `{ data, page, limit, total, totalPages }`. */
export const paginated = <T>(data: T[], { page, limit, total }: { page: number; limit: number; total: number }) =>
  json({ data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) })

export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new ApiError(400, "Invalid JSON body")
  }
  const result = schema.safeParse(body)
  if (!result.success) {
    throw new ApiError(400, "Validation failed", z.flattenError(result.error).fieldErrors)
  }
  return result.data
}

/** Wraps a route handler with uniform error responses. */
export function route<A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<Response>) {
  return async (request: Request, ...args: A) => {
    try {
      return await handler(request, ...args)
    } catch (error) {
      unstable_rethrow(error) // let Next.js handle its own control-flow errors (prerender bailouts, redirects)
      if (error instanceof ApiError) {
        return json({ error: error.message, fieldErrors: error.fieldErrors }, { status: error.status })
      }
      console.error("[api]", error)
      return json({ error: "Something went wrong. Please try again." }, { status: 500 })
    }
  }
}
