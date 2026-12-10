# VendaFácil

Aplicação web responsiva e instalável (PWA) para vendas, clientes, produtos, estoque e controles básicos da loja.

## Desenvolvimento

Requisitos: Node.js e npm.

```powershell
npm install
npm run dev
```

Para validar o build de produção:

```powershell
npm run build
npm run preview
```

## Recursos implementados

- Vendas com descontos, brindes, frete, parcelamento e geração de orçamento em PDF.
- Cadastro e histórico de clientes; produtos, fotos, preços e estoque.
- Catálogo PDF, recebíveis, relatórios locais e tema personalizável.
- Empresas, usuários pendentes, vínculos por empresa e alternância de empresa.
- Login, aprovação de usuários e dados por empresa no Supabase, com cópia local no IndexedDB e suporte a instalação como PWA.

## Versões

A versão do sistema fica em `package.json` e aparece no menu lateral e em Configurações. A cada atualização publicada:

1. Aumente a versão em `package.json` (MAJOR.MINOR.PATCH): PATCH para correções, MINOR para funcionalidades novas, MAJOR para mudanças grandes.
2. Adicione a nova versão no topo de `src/changelog.ts`, com data, título e o que mudou. Esse texto aparece na tela de Novidades.

O `npm run build` falha se as duas versões não baterem. Quem estiver com o app aberto recebe o aviso "Nova versão disponível" em até 5 minutos, e as novidades aparecem automaticamente na primeira abertura depois da atualização.

## Supabase

1. Defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em `.env.local` (e nas variáveis de ambiente da Vercel). Sem elas, o app roda em modo local de demonstração.
2. No SQL Editor do Supabase, execute `supabase/migrations/20261210000000_initial_schema.sql` uma vez.
3. Em Authentication → URL Configuration, coloque o endereço publicado em **Site URL** e em **Redirect URLs**.
4. Crie sua conta pelo app ("Primeiro acesso? Solicitar conta") e confirme o e-mail.
5. Execute `supabase/bootstrap_first_admin.sql` para tornar essa conta administrador geral e criar a empresa.
6. Novos usuários solicitam conta pelo app; o administrador geral aprova em Configurações → Usuários e empresas.

## Limites atuais

Os dados de cada empresa são salvos no Supabase como um único documento versionado. O app baixa a versão mais recente antes de cada gravação e ao voltar para a janela. Se duas pessoas salvarem exatamente ao mesmo tempo, a segunda recebe um aviso e precisa refazer a operação. As permissões por perfil (vendedor, estoquista etc.) controlam usuários e empresas, mas ainda não restringem individualmente cada tipo de cadastro dentro da empresa.

Para instalar no iPhone/iPad, abra o endereço HTTPS no Safari e use **Compartilhar → Adicionar à Tela de Início**. Android e navegadores desktop compatíveis oferecem a opção de instalar pelo próprio navegador.
