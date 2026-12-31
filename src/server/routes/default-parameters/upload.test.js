import { defaultParametersUpload } from './upload.js'

describe('#defaultParametersUpload', () => {
  describe('#saveRequest', () => {
    test.each([
      'Parameter upload version v1.0',
      'PARAMETER UPLOAD VERSION',
      'my upload versions'
    ])('Should leave out the %s row, as a template version', (id) => {
      expect(
        defaultParametersUpload.saveRequest({
          filename: 'parameters.csv',
          relativeYear: 2026,
          records: [
            { id, value: '' },
            { id: 'upload  version', value: '1' }
          ]
        })
      ).toEqual({
        filename: 'parameters.csv',
        relativeYear: 2026,
        parameters: [{ id: 'upload  version', value: '1' }]
      })
    })
  })

  describe('#readSaveRequest', () => {
    const request = {
      filename: 'parameters.csv',
      relativeYear: 2026,
      parameters: [{ id: 'COMC-AL', value: '£2,870.00' }]
    }

    test('Should accept what the uploading page sends', () => {
      expect(defaultParametersUpload.readSaveRequest(request)).toEqual(request)
    })

    test('Should accept empty text, which a CSV file can give', () => {
      const withEmptyText = {
        ...request,
        parameters: [{ id: '', value: '' }]
      }

      expect(defaultParametersUpload.readSaveRequest(withEmptyText)).toEqual(
        withEmptyText
      )
    })

    test('Should keep only the fields it knows', () => {
      expect(
        defaultParametersUpload.readSaveRequest({
          ...request,
          extra: true,
          parameters: [{ id: 'COMC-AL', value: '1', extra: true }]
        })
      ).toEqual({ ...request, parameters: [{ id: 'COMC-AL', value: '1' }] })
    })

    test.each([
      ['nothing', undefined],
      ['no file name', { ...request, filename: undefined }],
      [
        'a year that is not a whole number',
        { ...request, relativeYear: '2026' }
      ],
      ['no parameters', { ...request, parameters: undefined }],
      [
        'a parameter without an id',
        { ...request, parameters: [{ value: '1' }] }
      ],
      [
        'a value that is not text',
        { ...request, parameters: [{ id: 'COMC-AL', value: 1 }] }
      ]
    ])('Should refuse a request with %s', (_case, body) => {
      expect(defaultParametersUpload.readSaveRequest(body)).toBeUndefined()
    })
  })
})
