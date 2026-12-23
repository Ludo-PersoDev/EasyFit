<template>
  <div class="min-h-dvh bg-brand flex flex-col lg:flex-row">
    <!-- Champ de couleur avec l'anneau du logo -->
    <div class="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-8 text-white">
      <WeekRing :done="1" :total="3" class="w-48 lg:w-96" aria-hidden="true" />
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
import WeekRing from '../components/WeekRing.vue'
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