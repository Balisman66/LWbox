'use client'

import { auth } from './client'

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string
  operationType: OperationType
  path: string | null
  authInfo: {
    userId?: string | null
    email?: string | null
    emailVerified?: boolean | null
    isAnonymous?: boolean | null
    tenantId?: string | null
    providerInfo?: {
      providerId?: string | null
      email?: string | null
    }[]
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo))
  throw new Error(JSON.stringify(errInfo))
}

export class FirestoreTimeoutError extends Error {
  constructor(label = 'Tiempo de espera agotado al conectar con el servidor.') {
    super(label)
    this.name = 'FirestoreTimeoutError'
  }
}

export function withFirestoreTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 9000,
  label = 'Tiempo de espera agotado al conectar con el servidor.',
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new FirestoreTimeoutError(label))
    }, timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

export function formatFriendlyOnlineError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? ''
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Inicio de sesión cancelado.'
  }
  if (code === 'auth/popup-blocked') {
    return 'Tu navegador bloqueó la ventana de Google. Permite ventanas emergentes.'
  }
  if (code === 'auth/network-request-failed') {
    return 'Sin conexión al servidor de Google. Revisa tu internet e inténtalo de nuevo.'
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiados intentos. Espera unos segundos e inténtalo de nuevo.'
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Este dominio no está autorizado en Firebase Auth.'
  }

  let raw = err instanceof Error ? err.message : String(err ?? '')
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string }
      if (parsed?.error) raw = parsed.error
    } catch {
      // Keep raw fallback
    }
  }
  const lower = raw.toLowerCase()
  if (lower.includes('quota exceeded')) return 'Cuota diaria de Firestore alcanzada.'
  if (lower.includes('tiempo de espera') || lower.includes('timeout')) {
    return 'La conexión tardó demasiado. Inténtalo de nuevo.'
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Sin conexión con el servidor. Revisa tu red e inténtalo de nuevo.'
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Permisos insuficientes para leer tu perfil. Vuelve a iniciar sesión.'
  }
  if (raw.length > 0 && raw.length <= 120) return raw
  return 'No se pudo iniciar sesión con Google.'
}
