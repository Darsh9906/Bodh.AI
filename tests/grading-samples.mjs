// Fixed, semantically matched inputs. No expected scores or classifications.
// Translations are test-author translations, not a human-validated language benchmark.
export const gradingSamples = [
  { sample: "A", language: "English", transcript: "Backpropagation is used to train neural networks." },
  { sample: "A", language: "Gujarati-English", transcript: "Backpropagation નો ઉપયોગ neural networks ને train કરવા માટે થાય છે." },
  { sample: "A", language: "Hindi-English", transcript: "Backpropagation का उपयोग neural networks को train करने के लिए होता है।" },
  { sample: "B", language: "English", transcript: "Backpropagation calculates error and updates weights to improve accuracy." },
  { sample: "B", language: "Gujarati-English", transcript: "Backpropagation error ગણે છે અને accuracy સુધારવા માટે weights update કરે છે." },
  { sample: "B", language: "Hindi-English", transcript: "Backpropagation error की गणना करता है और accuracy सुधारने के लिए weights update करता है।" },
  { sample: "C", language: "English", transcript: "After a forward pass computes the loss, backpropagation uses the chain rule to compute gradients of the loss with respect to each parameter by propagating derivatives backward. Gradient descent then updates the weights in the negative gradient direction using a learning rate." },
  { sample: "C", language: "Gujarati-English", transcript: "Forward pass loss ગણે તે પછી, backpropagation chain rule નો ઉપયોગ કરીને derivatives ને પાછળની દિશામાં propagate કરે છે અને દરેક parameter ની સાપેક્ષે loss ના gradients ગણે છે. પછી gradient descent learning rate નો ઉપયોગ કરીને negative gradient ની દિશામાં weights update કરે છે." },
  { sample: "C", language: "Hindi-English", transcript: "Forward pass से loss की गणना होने के बाद, backpropagation chain rule का उपयोग करके derivatives को पीछे की दिशा में propagate करता है और हर parameter के सापेक्ष loss के gradients की गणना करता है। फिर gradient descent learning rate का उपयोग करके negative gradient की दिशा में weights update करता है।" },
];
