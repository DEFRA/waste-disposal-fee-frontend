import { validationMessages } from './validation-problem.js'

const type = 'https://tools.ietf.org/html/rfc9110#section-15.5.1'

describe('#validationMessages', () => {
  test('Should list every message, in order', () => {
    const body = JSON.stringify({
      type,
      title: 'One or more validation errors occurred.',
      status: 400,
      errors: {
        Parameters: [
          'The parameter COFF-DT is missing. Add the parameter to the file.'
        ],
        'Parameters[0]': [
          'The parameter COMC-AL must be between £0.00 and £999,999,999.99.',
          'Another message'
        ]
      }
    })

    expect(validationMessages(body)).toEqual([
      'The parameter COFF-DT is missing. Add the parameter to the file.',
      'The parameter COMC-AL must be between £0.00 and £999,999,999.99.',
      'Another message'
    ])
  })

  test('Should read the type and errors whatever their case', () => {
    const body = JSON.stringify({
      Type: type.toUpperCase(),
      Errors: { Parameters: ["'Parameters' must not be empty."] }
    })

    expect(validationMessages(body)).toEqual([
      "'Parameters' must not be empty."
    ])
  })

  test('Should give no messages for a validation problem without errors', () => {
    expect(validationMessages(JSON.stringify({ type }))).toEqual([])
  })

  test.each([
    ['nothing', undefined],
    ['text', 'No data for the specified year'],
    ['a list of errors', JSON.stringify([{ message: 'Invalid' }])],
    [
      'another problem type',
      JSON.stringify({ type: 'https://example.test', errors: {} })
    ],
    ['a problem with no type', JSON.stringify({ errors: { a: ['b'] } })],
    ['JSON that is not an object', 'null']
  ])('Should say %s is not a validation problem', (_case, body) => {
    expect(validationMessages(body)).toBeNull()
  })
})
