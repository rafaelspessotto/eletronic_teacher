# Rastreador de corrente

Página web para aprender eletrónica e encontrar avarias em circuitos. A placa aparece em 3D, a corrente aparece a correr pelas pistas e cada pista mostra a sua tensão.

Abre o `index.html` no Chrome ou no Edge. Não precisa de instalação, mas precisa de internet para carregar o Three.js.

## Modos

- **Aprender:** uma visita guiada pela tensão, corrente, resistência, Lei de Ohm, LEDs, potência, circuitos em série e em paralelo, o uso do multímetro (com um multímetro desenhado que se pode rodar), o condensador a carregar ao longo do tempo, o transístor como interruptor e um pisca-pisca com dois transístores.
- **Placa:** monta-se e testa-se no mesmo sítio. Arrastam-se componentes da gaveta (com os símbolos do esquema elétrico), desenham-se as pistas e mudam-se os valores no painel do componente; a simulação mostra a tensão em cada pista e avisa quando um componente aquece ou queima. Para procurar avarias, segue-se o circuito componente a componente e responde-se, em cada um, se a energia chega e se passa: as bolinhas da corrente só avançam até onde já se confirmou, e o diagnóstico aponta o componente ou a pista suspeita. Mudar um componente já testado apaga só as respostas dele.

## Componentes

Fonte DC, resistência, LED, díodo, condensador eletrolítico e cerâmico, interruptor, botão de pressão, fusível, lâmpada, fio, motor DC, texto na placa (serigrafia), microfone, altifalante, potenciómetro e transístor NPN (estes dois com três pernas). O potenciómetro roda-se com um deslizador no painel e a placa atualiza enquanto se arrasta; há um exemplo em [`exemplos/potenciometro-led.json`](exemplos/potenciometro-led.json).

## Simulação no tempo

O microfone produz um sinal pequeno (em câmara lenta, para se ver a tensão a mexer) e pode usar o microfone do computador. O altifalante toca no computador: um estalo quando a corrente salta, e um tom quando o sinal de um microfone chega até ele. O exemplo [`exemplos/microfone-amplificador.json`](exemplos/microfone-amplificador.json) amplifica o microfone com um transístor.

Ao clicar num condensador, o painel dele mostra o relógio da simulação: o botão ▶ põe o tempo a correr: os condensadores carregam e descarregam e os circuitos com transístores podem oscilar (o exemplo [`exemplos/pisca-pisca.json`](exemplos/pisca-pisca.json) pisca sozinho). O botão ao lado recomeça do zero, com os condensadores vazios, e há câmara lenta (¼×).

## Formato do circuito (JSON)

O circuito inteiro (componentes, pistas e anotações dos testes) cabe num ficheiro JSON. O formato está descrito em [`formato-circuito.schema.json`](formato-circuito.schema.json), em JSON Schema, e há um exemplo em [`exemplos/exemplo-dois-leds.json`](exemplos/exemplo-dois-leds.json).

Na página, a secção "O circuito em JSON" permite descarregar, copiar, abrir e editar o circuito. No Chrome e no Edge, o botão Guardar (ou Ctrl+S) grava diretamente num ficheiro, e a gravação repete-se sozinha sempre que se muda de modo. O botão da pasta (ou Ctrl+O) abre um circuito guardado e fica ligado a esse ficheiro.

## Estrutura

| Ficheiro | O que é |
|---|---|
| `index.html` | A página pronta a abrir. É gerada; não a edites à mão |
| `src/page.html` | HTML e CSS da página, com os marcadores onde o código é inserido |
| `src/motor.js` | Tipos de componentes, leitura do JSON e simulador elétrico (análise nodal em corrente contínua) |
| `src/app.js` | Cena 3D (Three.js), modos Placa e Aprender, multímetro, som e gravação |
| `exemplos/` | Circuitos de exemplo; o pisca-pisca também é usado no modo Aprender |
| `build.py` | Junta tudo no `index.html` |

Depois de mudar alguma coisa em `src/`, corre:

```
python build.py
```
