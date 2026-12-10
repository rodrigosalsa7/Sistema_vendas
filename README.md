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
- Armazenamento no IndexedDB do navegador e suporte a instalação como PWA.

## Limites atuais

Os dados e vínculos ficam neste navegador. O gerenciamento de usuários é demonstrativo: não existe autenticação real, convites por e-mail, sincronização ou controle de acesso seguro entre dispositivos. Não use como sistema de produção até conectar um backend com autenticação e autorização. O armazenamento local não tem custo, mas não sincroniza nem faz backup automaticamente.

Para instalar no iPhone/iPad, abra o endereço HTTPS no Safari e use **Compartilhar → Adicionar à Tela de Início**. Android e navegadores desktop compatíveis oferecem a opção de instalar pelo próprio navegador.
