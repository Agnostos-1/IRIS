import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { estCheminAppli } from '@/lib/redirection'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Rafraîchit la session — NE PAS supprimer ce bloc
  const { data: { user } } = await supabase.auth.getUser()

  // Routes protégées — redirige vers /auth/login si non connecté
  const protectedPaths = ['/dashboard', '/event', '/group', '/app']
  // Le lien d'invitation de l'application gère lui-même la connexion, comme
  // /join : il doit d'abord renvoyer un ordinateur vers le site, et ne
  // demander la connexion qu'ensuite.
  const estLienInvitation = request.nextUrl.pathname.startsWith('/app/rejoindre/')
    || request.nextUrl.pathname.startsWith('/app/groupes/rejoindre/')
  // La page d'installation s'adresse aussi à qui n'a pas encore de compte, et
  // la page de connexion de l'appli est celle où l'on arrive sans session.
  const estPagePublique = ['/app/installer', '/app/connexion'].includes(request.nextUrl.pathname)
  const isProtected = !estLienInvitation && !estPagePublique && protectedPaths.some(p =>
    request.nextUrl.pathname.startsWith(p)
  )

  if (isProtected && !user) {
    const url = request.nextUrl.clone()
    // L'appli a sa propre page de connexion, dans la portée du manifeste :
    // l'appli installée l'affiche chez elle, sans barre d'adresse.
    url.pathname = estCheminAppli(request.nextUrl.pathname) ? '/app/connexion' : '/auth/login'
    // Le chemin garde ses paramètres (ex. /app/bienvenue?retour=…), qui
    // seraient sinon perdus au retour de la connexion.
    url.search = ''
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    return NextResponse.redirect(url)
  }

  // / est accessible même connecté — la page d'accueil sert aussi de vitrine
  // On ajoute juste un lien "Mon dashboard" dans la nav si connecté

  return supabaseResponse
}

export const config = {
  matcher: [
    // app/sw.js et le manifeste doivent rester accessibles sans session :
    // Android les récupère avant toute connexion, et une redirection vers la
    // page de login suffit à faire échouer l'installation de l'application.
    // Les images étaient déjà exclues, d'où des icônes qui répondaient
    // correctement alors que le manifeste, lui, renvoyait une redirection.
    '/((?!_next/static|_next/image|favicon.ico|app/sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|webmanifest)$).*)',
  ],
}

