# QUERO+ Painel (Windows)

Programa que abre o painel e imprime as comandas sozinho, sem janela de confirmacao.

## Passo a passo (tudo pelo celular)
1. Crie uma conta no GitHub e um repositorio chamado `quero-painel` (publico).
2. Envie TODOS os arquivos desta pasta para o repositorio (inclusive a pasta `.github`).
3. Edite `package.json`: troque `SEU-USUARIO` pelo seu usuario do GitHub.
4. Edite `src/app-config.json`: troque o endereco pelo link do seu painel.
5. No GitHub, aba **Actions** > **Gerar instalador Windows** > **Run workflow**.
   Quando terminar, baixe o instalador em **Artifacts**.
6. Para publicar uma versao oficial (com atualizacao automatica): crie uma **Release/tag** `v1.0.0`.
   Versoes novas = tag nova (`v1.0.1`...) e o `version` do `package.json` igual.

## No computador do restaurante
1. Instale o `.exe`. O painel abre sozinho.
2. Menu **Painel > Configuracoes** (Ctrl+,): escolha a impressora termica e clique em **Imprimir teste**.
3. No Windows, deixe o papel da impressora com a mesma largura (80 mm ou 58 mm) e margens nenhuma.
4. No painel, ligue **Impressora e aceite automatico**.

## Seguranca
- A janela so carrega o endereco configurado; links externos abrem no navegador.
- O site so tem acesso a UMA funcao: imprimir (e so aceita pedido vindo do seu dominio).
- Sem acesso do site a arquivos, comandos ou configuracoes do computador.
