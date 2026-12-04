# Cuidar Mais — Cuidado Sênior e Acompanhamento Remoto

Aplicação web multi-tenant desenvolvida com **React + TypeScript + Vite + Tailwind CSS v4 + GSAP + Supabase (PostgreSQL, RLS, Storage e Edge Functions em Deno)** para controle de medicamentos, receitas médicas, consultas, hidratação, bem-estar e acionamento rápido de emergência por idosos, familiares e cuidadores particulares.

---

## Funcionalidades Implementadas

- **Separação Real: Tela Fácil do Idoso (`/#/idoso`) vs. Painel do Tutor (`/#/tutor/*`)**:
  - **Tela Fácil do Idoso**: interface visual sem jargões técnicos, botões gigantes, navegação simplificada de 4 ações (**Início**, **Remédios**, **Água**, **Ajuda**), organização de medicamentos por **Manhã / Tarde / Noite**, copo visual de hidratação por número de copos, check-in visual **"Como Estou Hoje?"**, consultas em linguagem simples, ajuste de letra em 3 níveis (**A / A+ / A++**), **Alto Contraste WCAG AAA**, **Leitura em Voz Alta (`pt-BR`)** e opção de **Reduzir Animações**.
  - **Painel do Tutor / Cuidador**: gestão clínica completa com alternância rápida para **Tela do Idoso** e proteção opcional por **código PIN numérico (4–6 dígitos com hash SHA-256 com salt no servidor)** para impedir que o idoso acesse configurações técnicas acidentalmente.
  - **Modo Claro** e **Modo Escuro** com transição circular GSAP (respeitando `prefers-reduced-motion` e a opção Reduzir Animações) e barras de rolagem padronizadas.
- **Botões de Emergência em Destaque**:
  - Acionamento rápido para **Chamar Família / Cuidador**, **SAMU (192)** e **Bombeiros (193)** com link telefônico direto (`tel:`), exibição imediata do cartão de saúde (tipo sanguíneo, alergias, condições crônicas e instruções) e notificação simultânea aos cuidadores.
- **Medicamentos & Check-in Remoto**:
  - Agenda diária com confirmação em um toque (**JÁ TOMEI** / **Tomei Agora**), atualização automática de estoque, alertas de estoque baixo e upload opcional de foto da embalagem.
- **Cofre de Receitas Médicas**:
  - Armazenamento de receitas com médico, CRM, validade e upload real de fotos (JPG, PNG, WebP) ou PDF no bucket `cm-media` do Supabase Storage.
- **Agenda de Consultas**:
  - Controle de consultas futuras e concluídas, preparo pré-consulta, acompanhante responsável e anotações pós-consulta.
- **Consumo de Água & Diário de Bem-Estar**:
  - Registro por copos na Tela do Idoso e por `ml` + gráfico semanal no Painel do Tutor, além de diário de pressão arterial, glicemia, humor, sintomas e necessidades.
- **Relatório Clínico para Consulta**:
  - Filtro de período (**7, 15 ou 30 dias**) com resumo de adesão, hidratação, bem-estar e consultas, pronto para **Impressão / PDF (`@media print`)** e **Exportação CSV**.
- **Central WhatsApp (Evolution API + Anti-Ban + Assistente IA 5 Nós)**:
  - Integração somente leitura com instâncias existentes da Evolution API (auto-fallback v1/v2), proteção SSRF, chaves mascaradas, sanitização de telefones brasileiros (`55 + DDD + número`), Anti-Ban em 7 camadas, eventos automáticos e Fluxo IA de 5 Nós com Base de Conhecimento e Simulador.
- **Guia Interativo do Usuário**:
  - Disponível em `/guia.html` com busca instantânea, alternância de tema/tamanho de fonte e instruções práticas.

---

## Arquitetura e Segurança

A aplicação segue rigorosamente a separação de responsabilidades multi-tenant:

1. **Frontend (`src/`)**: camada de apresentação em React + TypeScript + `HashRouter`. Não acessa tabelas de negócio diretamente via `supabase.from()` e não armazena segredos de API.
2. **Backend 100% em Supabase Edge Functions (`supabase/functions/cm-*`)**:
   - Validação de JWT via Supabase Auth e resolução exclusiva do `tenant_id` no servidor (`cm_tenant_members`).
   - `cm-workspace` — bootstrap, configurações do espaço, portal padrão e verificação server-side do PIN do Tutor (`verify_tutor_pin`).
   - `cm-care` — CRUD completo de idosos (incluindo perfil individual de acessibilidade), cuidadores, medicamentos, doses, receitas, consultas, água, bem-estar e alertas de emergência.
   - `cm-media` — upload autenticado com validação de MIME/tamanho para o bucket `cm-media`.
   - `cm-evolution` — configuração Evolution API, listagem somente leitura de instâncias (`fetchInstances`) e envio com guardrails Anti-Ban.
   - `cm-ai` — configuração OpenAI, base de conhecimento, fluxo 5 nós e simulador de assistente.
   - `cm-webhook-evolution` — recepção de webhooks do WhatsApp com validação por segredo e execução do fluxo de 5 nós.
3. **Banco de Dados (`supabase/migrations/`)**:
   - Todas as tabelas, índices, políticas e bucket utilizam o prefixo `cm_` / `cm-` para convivência segura em projetos compartilhados.
   - **Row Level Security (RLS)** habilitado em todas as tabelas; tabelas sensíveis (`cm_evolution_config`, `cm_ai_agent_config`) bloqueadas para acesso direto do cliente (`USING (false)`).

### Migrations Versionadas

- `supabase/migrations/20261126000100_cm_core_schema.sql` — estrutura principal de cuidado sênior, RLS e bucket `cm-media`.
- `supabase/migrations/20261126000200_cm_integrations_schema.sql` — Evolution API, logs de mensagens, Agente IA, Base de Conhecimento, Fluxos 5 Nós e sessões.
- `supabase/migrations/20261126000300_cm_accessibility_and_portals.sql` — separação de portal padrão (`elder`/`tutor`), hash seguro de PIN do Tutor e perfil individual de acessibilidade do idoso.

---

## Execução Local

### 1. Variáveis de Ambiente

Copie `.env.example` para `.env.local` e preencha apenas as variáveis públicas do seu projeto Supabase:

```env
VITE_SUPABASE_URL="https://seu-projeto.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sua-chave-publica-anon-ou-publishable"
VITE_SUPABASE_PROJECT_ID="seu-project-id"
```

> **Sem conta configurada?** Na tela de entrada, escolha **Tela do Idoso (Fácil)** ou **Painel do Tutor** no Modo Demonstração Interativo (código PIN padrão na demo: `1234`).

### 2. Instalar Dependências e Rodar

```bash
npm install
npm run dev
```

A aplicação inicia em `http://localhost:3000`. O guia interativo fica acessível em `http://localhost:3000/guia.html`.

### 3. Testes Automatizados e Build

```bash
# Testes unitários (acessibilidade, telefone BR, Anti-Ban e métricas clínicas)
npx tsx --test src/utils/accessibility.test.ts src/utils/phone.test.ts src/utils/antiban.test.ts src/utils/careMetrics.test.ts

# Verificação de tipos e build de produção
npm run lint
npm run build
```

---

## Deploy no Supabase (Migrations e Edge Functions)

Com a Supabase CLI autenticada e linkada ao projeto:

```bash
supabase db push

supabase functions deploy cm-workspace
supabase functions deploy cm-care
supabase functions deploy cm-media
supabase functions deploy cm-evolution
supabase functions deploy cm-ai
supabase functions deploy cm-webhook-evolution --no-verify-jwt
```

Configure `CM_WEBHOOK_SECRET` nos segredos das Edge Functions do projeto Supabase para proteger o endpoint `cm-webhook-evolution`.
