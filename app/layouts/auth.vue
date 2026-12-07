<template>
  <div class="auth">
    <section class="auth-art" aria-hidden="true">
      <AppLogo light :size="40" />
      <div>
        <h2>Smarter Pricing. Better Decisions.</h2>
        <p>Suppliers submit prices with their reasons, item managers approve them, and procurement sees why every product cost changed.</p>
        <svg class="chart" viewBox="0 0 420 200">
          <g stroke="#334155" stroke-width="1"><line x1="20" y1="170" x2="400" y2="170" /><line x1="20" y1="120" x2="400" y2="120" /><line x1="20" y1="70" x2="400" y2="70" /></g>
          <g fill="#1E293B"><rect x="40" y="110" width="34" height="60" rx="4" /><rect x="110" y="95" width="34" height="75" rx="4" /><rect x="180" y="120" width="34" height="50" rx="4" /><rect x="250" y="80" width="34" height="90" rx="4" /><rect x="320" y="60" width="34" height="110" rx="4" /></g>
          <polyline points="57,100 127,84 197,108 267,66 337,44" fill="none" stroke="#2DD4BF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          <g fill="#2DD4BF"><circle cx="57" cy="100" r="5" /><circle cx="127" cy="84" r="5" /><circle cx="197" cy="108" r="5" /><circle cx="267" cy="66" r="5" /><circle cx="337" cy="44" r="6" /></g>
        </svg>
      </div>
      <p class="small">Randicor Epic Sdn Bhd</p>
    </section>
    <section class="auth-form">
      <slot />
    </section>
  </div>
</template>
