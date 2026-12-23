<template>
  <div class="min-h-dvh bg-brand flex flex-col lg:flex-row">
    <!-- Champ de couleur avec l'anneau du logo -->
    <div class="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-8 text-white">
      <svg viewBox="0 0 300 300" class="w-48 lg:w-96" aria-hidden="true">
        <g fill="none" stroke-width="24" stroke-linecap="round">
          <path d="M169.1 29.5A122 122 0 0 1 263.9 193.7" stroke="#34d399" />
          <path d="M244.8 226.8A122 122 0 0 1 55.2 226.8" stroke="#6d64e0" />
          <path d="M36.1 193.7A122 122 0 0 1 130.9 29.5" stroke="#6d64e0" />
        </g>
        <path d="M75 150h22l18-34 20 74 20-62 18 44 14-22h38" fill="none" stroke="#34d399" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="92" y="138" width="116" height="24" fill="#fff" />
        <rect x="82" y="116" width="20" height="68" rx="6" fill="#c7d2fe" />
        <rect x="198" y="116" width="20" height="68" rx="6" fill="#c7d2fe" />
        <rect x="68" y="128" width="11" height="44" rx="4" fill="#fff" />
        <rect x="221" y="128" width="11" height="44" rx="4" fill="#fff" />
      </svg>
      <p class="text-4xl lg:text-5xl font-semibold tracking-tight">EasyFit</p>
    </div>

    <div class="bg-white rounded-t-[32px] lg:rounded-none lg:w-[480px] lg:flex lg:flex-col lg:justify-center px-6 pt-8 pb-10 lg:px-12">
      <form @submit.prevent="handleAuth" class="w-full max-w-md mx-auto space-y-5">
        <h1 class="text-3xl font-semibold tracking-tight">{{ isLogin ? 'Connexion' : 'Créer mon compte' }}</h1>

        <div>
          <label for="email" class="label">Email</label>
          <input id="email" v-model="email" type="email" required autocomplete="email" class="field" />
        </div>
        <div>
          <label for="password" class="label">Mot de passe</label>
          <input id="password" v-model="password" type="password" required :autocomplete="isLogin ? 'current-password' : 'new-password'" class="field" />
        </div>

        <button type="submit" class="btn-primary w-full min-h-[56px] text-lg">
          {{ isLogin ? 'Se connecter' : 'S\'inscrire' }}
        </button>
        <button type="button" @click="isLogin = !isLogin" class="w-full min-h-[44px] font-medium text-brand hover:underline">
          {{ isLogin ? 'Pas encore de compte ? S\'inscrire' : 'Déjà un compte ? Se connecter' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'

const router = useRouter()
const email = ref('')
const password = ref('')
const isLogin = ref(true)

// Si l'utilisateur arrive sur la page de login mais est déjà connecté, on le redirige
onMounted(async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (session) {
    checkUserProfile(session.user.id)
  }
})

const checkUserProfile = async (userId) => {
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .single()
    
  if (data) {
    router.push('/dashboard') // Il a déjà fini son onboarding
  } else {
    router.push('/onboarding') // Il doit faire l'onboarding
  }
}

const handleAuth = async () => {
  if (isLogin.value) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.value, password: password.value })
    if (error) {
      alert(error.message)
    } else if (data.session) {
      checkUserProfile(data.session.user.id)
    }
  } else {
    const { error } = await supabase.auth.signUp({ email: email.value, password: password.value })
    if (error) alert(error.message)
    else alert("Compte créé ! Connecte-toi maintenant.")
  }
}
</script>