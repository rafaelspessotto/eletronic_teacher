# Rastreador de corrente

Página web para aprender eletrónica e encontrar avarias em circuitos. A placa aparece em 3D, a corrente aparece a correr pelas pistas e cada pista mostra a sua tensão.

Abre o `index.html` no Chrome ou no Edge. Não precisa de instalação, mas precisa de internet para carregar o Three.js.

## Modos

- **Aprender:** uma visita guiada pela tensão, corrente, resistência, Lei de Ohm, LEDs, potência, circuitos em série e em paralelo, e o uso do multímetro (com um multímetro desenhado que se pode rodar).
- **Testar:** segue-se o circuito componente a componente e responde-se, em cada um, se a energia chega e se passa. A placa mostra até onde a energia foi confirmada e o diagnóstico aponta o componente ou a pista suspeita.
- **Editar:** arrastam-se componentes a partir de uma gaveta com os símbolos do esquema elétrico e desenham-se as pistas. Os valores mudam-se no painel do componente; as cores da resistência acompanham o valor. A simulação mostra a tensão em cada pista e avisa quando um componente aquece ou queima.

## Componentes

Fonte DC, resistência, LED, díodo, condensador eletrolítico e cerâmico, interruptor, botão de pressão, fusível, lâmpada e fio. Por agora, só componentes de duas pernas.

## Formato do circuito (JSON)

O circuito inteiro (componentes, pistas e anotações dos testes) cabe num ficheiro JSON. O formato está descrito em [`formato-circuito.schema.json`](formato-circuito.schema.json), em JSON Schema, e há um exemplo em [`exemplos/exemplo-dois-leds.json`](exemplos/exemplo-dois-leds.json).

Na página, a secção "O circuito em JSON" permite descarregar, copiar, abrir e editar o circuito. No Chrome e no Edge, o botão Guardar (ou Ctrl+S) grava diretamente num ficheiro, e a gravação repete-se sozinha sempre que se muda de modo.

## Estrutura

| Ficheiro | O que é |
|---|---|
| `index.html` | A página pronta a abrir. É gerada; não a edites à mão |
| `src/page.html` | HTML e CSS da página, com os marcadores onde o código é inserido |
| `src/motor.js` | Tipos de componentes, leitura do JSON e simulador elétrico (análise nodal em corrente contínua) |
| `src/app.js` | Cena 3D (Three.js), editor, modos Testar e Aprender, multímetro e gravação |
| `build.py` | Junta tudo no `index.html` |

Depois de mudar alguma coisa em `src/`, corre:

```
python build.py
```
