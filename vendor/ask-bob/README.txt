What Ask Bob is made of
=======================

Bob turns a question into numbers that stand for its meaning, on your own device, and picks the answer that fits best.
Nothing you type to him is in these files.

model.onnx.gz and words.txt.gz
  bge-small-en-v1.5 (BAAI, https://huggingface.co/BAAI/bge-small-en-v1.5), MIT License, changed for Prismal Planning:
  trained further on questions about budgets and calendars, its unused word pieces left out, and stored at 8 bits.
ort.wasm.bundle.min.js and ort-wasm-simd-threaded.wasm.gz
  ONNX Runtime Web 1.31.1 (Microsoft, https://github.com/microsoft/onnxruntime), MIT License, unchanged but compressed.
  What it's made with in turn: https://github.com/microsoft/onnxruntime/blob/v1.31.1/ThirdPartyNotices.txt

Thank you to the people who asked, gathered, and shared the questions he learned from
-------------------------------------------------------------------------------------

Each set was filtered, sorted, and shortened to the questions that fit.

  Banking77, NLU++, and MINDS-14 (PolyAI)       Creative Commons Attribution 4.0
  MASSIVE (Amazon) and SLURP                    Creative Commons Attribution 4.0
  CLINC150 (Larson and others, 2019)            Creative Commons Attribution 3.0
  WildChat-1M (Zhao and others, 2024)           Open Data Commons Attribution License 1.0
  MultiDoGO (Amazon)                            Community Data License Agreement, Permissive 1.0
  Disfl-QA and Taskmaster (Google)              Creative Commons Attribution 4.0
  ABCD (ASAPP Research, 2021)                   MIT License
  OpenAssistant Conversations (LAION)           Apache License 2.0
  Questions to the CFPB and the IRS             Public domain

  https://creativecommons.org/licenses/by/4.0/
  https://creativecommons.org/licenses/by/3.0/
  https://opendatacommons.org/licenses/by/1-0/
  https://cdla.dev/permissive-1-0/
  https://www.apache.org/licenses/LICENSE-2.0

The MIT License, for bge-small-en-v1.5 and ABCD
-----------------------------------------------

Copyright (c) 2022 staoxiao
Copyright (c) 2021 ASAPP Research

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The MIT License, for ONNX Runtime Web
-------------------------------------

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
